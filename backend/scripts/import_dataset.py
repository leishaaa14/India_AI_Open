import json
from pathlib import Path
from app.db import Base, engine, SessionLocal
from app.models import Restaurant, Dish
DATA=Path(__file__).resolve().parents[2]/"dataset"/"twiggy_genie_v1"
def rows(file):
    obj=json.loads((DATA/file).read_text(encoding="utf-8"))
    if isinstance(obj,list): return obj
    if isinstance(obj,dict):
        for v in obj.values():
            if isinstance(v,list): return v
    raise ValueError(f"Unexpected structure in {file}")
def main():
    rs,ds=rows("restaurants.json"),rows("dishes.json")
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        for x in rs:
            db.merge(Restaurant(id=str(x["id"]),name=x["name"],city=x["city"],cuisine=x["cuisine"],description=x.get("description", ""),lat=float(x["lat"]),lng=float(x["lng"]),rating=float(x["rating"]),open_hours=x["open_hours"],is_open=bool(x["is_open"]),price_band=int(x["price_band"])))
        db.commit()
        for x in ds:
            a=x.get("allergens",[])
            if isinstance(a,str): a=[v for v in a.split(";") if v]
            db.merge(Dish(id=str(x["id"]),restaurant_id=str(x["restaurant_id"]),name=x["name"],veg_type=x["veg_type"],jain_friendly=bool(x["jain_friendly"]),spice_level=int(x["spice_level"]),allergens=a,price=int(x["price"]),prep_minutes=int(x["prep_minutes"]),rating=float(x["rating"])))
        db.commit()
    print(f"Imported {len(rs)} restaurants and {len(ds)} dishes")
if __name__=="__main__": main()
