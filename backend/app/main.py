from .auth import router as auth_router, verify_internal_user
from datetime import datetime, timedelta, timezone
from math import radians, sin, cos, sqrt, atan2
from typing import Optional

from fastapi import FastAPI, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, func
from sqlalchemy.orm import Session, selectinload

from .db import Base, engine, SessionLocal
from .models import (
    Restaurant, Dish, Cart, CartItem, Order, OrderConfirmation
)

app = FastAPI(title="Twiggy Commerce API", version="1.0.0")



app.include_router(auth_router)
@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def user_id(
    x_twiggy_user: str = Header(default=""),
    x_twiggy_signature: str = Header(default=""),
) -> str:
    return verify_internal_user(
        x_twiggy_user,
        x_twiggy_signature,
    )

def normalize_allergens(values):
    aliases = {
        "peanuts": "peanut",
        "groundnut": "peanut",
        "milk": "dairy",
        "lactose": "dairy",
        "tree nuts": "nuts",
    }
    return {aliases.get(v.lower().strip(), v.lower().strip()) for v in values}


def allowed_diet(dish, diet):
    if not diet:
        return True
    diet = diet.lower().strip()
    if diet == "veg":
        return dish.veg_type == "veg"
    if diet == "jain":
        return dish.veg_type == "veg" and dish.jain_friendly
    if diet == "eggetarian":
        return dish.veg_type in ("veg", "egg")
    if diet == "nonveg":
        return True
    raise HTTPException(400, "Unsupported diet. Use veg, jain, eggetarian or nonveg.")


def allowed_allergens(dish, allergens):
    blocked = normalize_allergens(allergens)
    present = normalize_allergens(dish.allergens or [])
    return not bool(blocked.intersection(present))


def get_active_cart(db, uid):
    cart = db.scalar(
        select(Cart)
        .where(Cart.user_id == uid, Cart.status == "active")
        .options(selectinload(Cart.items).selectinload(CartItem.dish))
        .order_by(Cart.created_at.desc())
    )
    if cart is None:
        cart = Cart(user_id=uid, status="active")
        db.add(cart)
        db.commit()
        db.refresh(cart)
        cart.items = []
    return cart


def cart_snapshot(cart):
    return [
        {
            "dish_id": item.dish_id,
            "name": item.dish.name,
            "quantity": item.quantity,
            "price": item.dish.price,
            "subtotal": item.dish.price * item.quantity,
            "restaurant_id": item.dish.restaurant_id,
        }
        for item in cart.items
    ]


def haversine_km(lat1, lon1, lat2, lon2):
    radius = 6371
    dlat = radians(lat2 - lat1)
    dlon = radians(lon2 - lon1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2) ** 2
    return 2 * radius * atan2(sqrt(a), sqrt(1 - a))


CITY_CENTRES = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567),
}


class AddItemRequest(BaseModel):
    dish_id: str = Field(min_length=5, max_length=8, pattern=r"^D[0-9]{4}$")
    quantity: int = Field(default=1, ge=1, le=20)
    diet: Optional[str] = Field(default=None, max_length=20)
    allergens: list[str] = Field(default_factory=list, max_length=20)


class PreviewRequest(BaseModel):
    city: str = Field(min_length=2, max_length=80)
    delivery_address: str = Field(min_length=3, max_length=500)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(
        min_length=36,
        max_length=36,
        pattern=r"^[0-9a-fA-F-]{36}$"
    )
    confirm_high_value: bool = False


@app.get("/")
def root():
    return {"service": "Twiggy Commerce API", "status": "running"}


@app.get("/health")
def health():
    try:
        with engine.connect() as connection:
            connection.exec_driver_sql("SELECT 1")
        return {"status": "healthy", "database": "connected"}
    except Exception:
        return {"status": "degraded", "database": "unavailable"}


@app.get("/restaurants")
def search_restaurants(
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    q: Optional[str] = None,
    open_only: bool = True,
    diet: Optional[str] = None,
    allergens: list[str] = Query(default=[]),
    db: Session = Depends(get_db),
):
    stmt = select(Restaurant).options(selectinload(Restaurant.dishes))

    if city:
        stmt = stmt.where(func.lower(Restaurant.city) == city.lower())
    if cuisine:
        stmt = stmt.where(func.lower(Restaurant.cuisine).like(f"%{cuisine.lower()}%"))
    if q:
        term = f"%{q.lower()}%"
        stmt = stmt.where(
            func.lower(Restaurant.name).like(term)
            | func.lower(Restaurant.description).like(term)
        )
    if open_only:
        stmt = stmt.where(Restaurant.is_open.is_(True))

    restaurants = db.scalars(stmt).all()
    results = []

    for restaurant in restaurants:
        eligible = [
            dish for dish in restaurant.dishes
            if allowed_diet(dish, diet)
            and allowed_allergens(dish, allergens)
        ]
        if diet or allergens:
            if not eligible:
                continue

        results.append({
            "id": restaurant.id,
            "name": restaurant.name,
            "city": restaurant.city,
            "cuisine": restaurant.cuisine,
            "description": restaurant.description,
            "rating": restaurant.rating,
            "open_hours": restaurant.open_hours,
            "is_open": restaurant.is_open,
            "price_band": restaurant.price_band,
            "eligible_dish_count": len(eligible),
        })

    return {"count": len(results), "restaurants": results}


@app.get("/restaurants/{restaurant_id}/menu")
def get_menu(
    restaurant_id: str,
    diet: Optional[str] = None,
    allergens: list[str] = Query(default=[]),
    max_price: Optional[int] = None,
    spice_max: Optional[int] = Query(default=None, ge=0, le=5),
    db: Session = Depends(get_db),
):
    restaurant = db.get(Restaurant, restaurant_id)
    if not restaurant:
        raise HTTPException(404, "Restaurant not found")

    stmt = select(Dish).where(Dish.restaurant_id == restaurant_id)
    if max_price is not None:
        stmt = stmt.where(Dish.price <= max_price)
    if spice_max is not None:
        stmt = stmt.where(Dish.spice_level <= spice_max)

    dishes = db.scalars(stmt.order_by(Dish.name)).all()
    results = []

    for dish in dishes:
        if not allowed_diet(dish, diet):
            continue
        if not allowed_allergens(dish, allergens):
            continue

        results.append({
            "id": dish.id,
            "name": dish.name,
            "veg_type": dish.veg_type,
            "jain_friendly": dish.jain_friendly,
            "spice_level": dish.spice_level,
            "allergens": dish.allergens,
            "price": dish.price,
            "prep_minutes": dish.prep_minutes,
            "rating": dish.rating,
        })

    return {
        "restaurant_id": restaurant.id,
        "restaurant_name": restaurant.name,
        "is_open": restaurant.is_open,
        "count": len(results),
        "dishes": results,
    }



@app.get("/dishes/search")
def search_dishes(
    city: str,
    q: Optional[str] = None,
    diet: Optional[str] = None,
    max_price: Optional[int] = Query(default=None, ge=0),
    spice_min: Optional[int] = Query(default=None, ge=0, le=5),
    spice_max: Optional[int] = Query(default=None, ge=0, le=5),
    allergens: list[str] = Query(default=[]),
    open_only: bool = True,
    limit: int = Query(default=15, ge=1, le=50),
    db: Session = Depends(get_db),
):
    if diet:
        diet = diet.strip().lower()
        diet = {
            "vegetarian": "veg",
            "non-vegetarian": "non_veg",
            "non vegetarian": "non_veg",
            "non-veg": "non_veg"
        }.get(diet, diet)

    if spice_min is not None and spice_max is not None:
        if spice_min > spice_max:
            raise HTTPException(400, "Invalid spice range")

    stmt = (
        select(Dish, Restaurant)
        .join(Restaurant, Dish.restaurant_id == Restaurant.id)
        .where(func.lower(Restaurant.city) == city.strip().lower())
    )

    if open_only:
        stmt = stmt.where(Restaurant.is_open.is_(True))

    if q and q.strip():
        for word in q.strip().lower().split():
            stmt = stmt.where(
                func.lower(Dish.name).contains(word, autoescape=True)
            )

    if max_price is not None:
        stmt = stmt.where(Dish.price <= max_price)

    if spice_min is not None:
        stmt = stmt.where(Dish.spice_level >= spice_min)

    if spice_max is not None:
        stmt = stmt.where(Dish.spice_level <= spice_max)

    rows = db.execute(
        stmt.order_by(Dish.rating.desc(), Dish.id)
    ).all()

    results = []

    for dish, restaurant in rows:
        if not allowed_diet(dish, diet):
            continue

        if not allowed_allergens(dish, allergens):
            continue

        results.append({
            "id": dish.id,
            "name": dish.name,
            "restaurant_id": restaurant.id,
            "restaurant_name": restaurant.name,
            "city": restaurant.city,
            "veg_type": dish.veg_type,
            "jain_friendly": dish.jain_friendly,
            "spice_level": dish.spice_level,
            "allergens": dish.allergens,
            "price": dish.price,
            "prep_minutes": dish.prep_minutes,
            "rating": dish.rating,
        })

        if len(results) >= limit:
            break

    return {
        "count": len(results),
        "dishes": results,
    }

@app.post("/cart/items")
def add_to_cart(
    request: AddItemRequest,
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    dish = db.get(Dish, request.dish_id)
    if not dish:
        raise HTTPException(404, "Dish not found")

    restaurant = db.get(Restaurant, dish.restaurant_id)
    if not restaurant or not restaurant.is_open:
        raise HTTPException(409, "Restaurant is currently closed")

    if not allowed_diet(dish, request.diet):
        raise HTTPException(400, "Dish does not satisfy the requested diet")
    if not allowed_allergens(dish, request.allergens):
        raise HTTPException(400, "Dish contains a restricted allergen")

    cart = get_active_cart(db, uid)
    if cart.items and cart.items[0].dish.restaurant_id != dish.restaurant_id:
        raise HTTPException(409, "A cart can contain dishes from only one restaurant")

    existing = next((x for x in cart.items if x.dish_id == dish.id), None)
    if existing:
        if existing.quantity + request.quantity > 20:
            raise HTTPException(400, "Maximum quantity per dish is 20")
        existing.quantity += request.quantity
    else:
        cart.items.append(CartItem(dish_id=dish.id, quantity=request.quantity))

    db.commit()
    cart = get_active_cart(db, uid)

    return {
        "message": "Item added",
        "cart_id": cart.id,
        "items": cart_snapshot(cart),
        "total": sum(x["subtotal"] for x in cart_snapshot(cart)),
    }


@app.get("/cart")
def view_cart(
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    cart = get_active_cart(db, uid)
    items = cart_snapshot(cart)
    return {
        "cart_id": cart.id,
        "items": items,
        "total": sum(x["subtotal"] for x in items),
    }


@app.delete("/cart")
def clear_cart(
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    cart = get_active_cart(db, uid)
    cart.items.clear()
    db.commit()
    return {"message": "Cart cleared", "cart_id": cart.id}


@app.post("/orders/preview")
def preview_order(
    request: PreviewRequest,
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    if (request.latitude is None) != (request.longitude is None):
        raise HTTPException(400, "Latitude and longitude must be supplied together")

    cart = get_active_cart(db, uid)
    if not cart.items:
        raise HTTPException(400, "Cart is empty")

    restaurant = cart.items[0].dish.restaurant
    if not restaurant.is_open:
        raise HTTPException(409, "Restaurant is closed")

    if restaurant.city.lower() != request.city.lower():
        raise HTTPException(400, "Delivery city must match the restaurant city")

    items = cart_snapshot(cart)
    total = sum(x["subtotal"] for x in items)
    prep = max(x.dish.prep_minutes for x in cart.items)

    destination = CITY_CENTRES.get(restaurant.city)
    if request.latitude is not None and request.longitude is not None:
        destination = (request.latitude, request.longitude)

    if destination:
        distance = haversine_km(
            restaurant.lat, restaurant.lng,
            destination[0], destination[1]
        )
        travel = max(10, round((distance / 20) * 60))
    else:
        travel = 30

    eta = prep + travel

    confirmation = OrderConfirmation(
        user_id=uid,
        cart_id=cart.id,
        cart_snapshot=items,
        total=total,
        city=request.city,
        delivery_address=request.delivery_address,
        eta_minutes=eta,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    db.add(confirmation)
    db.commit()
    db.refresh(confirmation)

    return {
        "confirmation_id": confirmation.id,
        "expires_at": confirmation.expires_at,
        "expires_in_minutes": 10,
        "restaurant": restaurant.name,
        "items": items,
        "total": total,
        "delivery_address": request.delivery_address,
        "eta_minutes": eta,
        "requires_additional_confirmation": total > 2000,
        "message": "Review this order. Explicit confirmation is required before placement.",
    }


@app.post("/orders")
def place_order(
    request: PlaceOrderRequest,
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    # Lock the confirmation row so concurrent requests cannot both consume it.
    confirmation = db.scalar(
        select(OrderConfirmation)
        .where(OrderConfirmation.id == request.confirmation_id)
        .with_for_update()
    )

    if not confirmation or confirmation.user_id != uid:
        raise HTTPException(404, "Confirmation not found")
    if confirmation.used:
        raise HTTPException(409, "Confirmation has already been used")
    if confirmation.expires_at < datetime.now(timezone.utc):
        raise HTTPException(410, "Confirmation has expired")

    cart = get_active_cart(db, uid)
    current_snapshot = cart_snapshot(cart)

    if cart.id != confirmation.cart_id or current_snapshot != confirmation.cart_snapshot:
        raise HTTPException(409, "Cart changed after preview. Preview the order again.")

    if confirmation.total > 2000 and not request.confirm_high_value:
        raise HTTPException(
            409,
            "Order exceeds â‚¹2,000. Additional explicit confirmation is required."
        )

    restaurant_id = confirmation.cart_snapshot[0]["restaurant_id"]
    restaurant = db.get(Restaurant, restaurant_id)
    if not restaurant or not restaurant.is_open:
        raise HTTPException(409, "Restaurant is currently closed")

    # Re-check the confirmation after acquiring the database row lock.
    if confirmation.used:
        raise HTTPException(409, "Confirmation has already been used")

    order = Order(
        user_id=uid,
        restaurant_id=restaurant_id,
        status="PLACED",
        total=confirmation.total,
        city=confirmation.city,
        delivery_address=confirmation.delivery_address,
        eta_minutes=confirmation.eta_minutes,
        items=confirmation.cart_snapshot,
    )

    confirmation.used = True
    cart.status = "ordered"

    db.add(order)
    db.commit()
    db.refresh(order)

    return {
        "message": "Order placed successfully",
        "order_id": order.id,
        "status": order.status,
        "total": order.total,
        "eta_minutes": order.eta_minutes,
    }


@app.get("/orders/{order_id}")
def track_order(
    order_id: str,
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order or order.user_id != uid:
        raise HTTPException(404, "Order not found")

    return {
        "order_id": order.id,
        "status": order.status,
        "total": order.total,
        "restaurant_id": order.restaurant_id,
        "delivery_address": order.delivery_address,
        "eta_minutes": order.eta_minutes,
        "created_at": order.created_at,
    }


@app.post("/orders/{order_id}/cancel")
def cancel_order(
    order_id: str,
    uid: str = Depends(user_id),
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if not order or order.user_id != uid:
        raise HTTPException(404, "Order not found")

    if order.status not in ("PLACED", "ACCEPTED"):
        raise HTTPException(409, "Order can no longer be cancelled")

    order.status = "CANCELLED"
    db.commit()

    return {"order_id": order.id, "status": order.status}
