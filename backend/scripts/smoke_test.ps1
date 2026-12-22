$ErrorActionPreference = "Stop"
$Base = "http://127.0.0.1:8000"
$Headers = @{ "X-User-ID" = "twiggy-smoke-test" }

function Check($Name, $Condition) {
    if (-not $Condition) {
        throw "FAILED: $Name"
    }
    Write-Host "PASS: $Name" -ForegroundColor Green
}

Write-Host "`n========== TWIGGY COMMERCE API TESTS ==========" -ForegroundColor Cyan

# 1. Health
$health = Invoke-RestMethod "$Base/health"
Check "API health and database" ($health.status -eq "healthy")

# 2. Restaurant search
$restaurants = Invoke-RestMethod "$Base/restaurants?city=Bengaluru"
Check "Restaurant search" ($restaurants.count -gt 0)

# 3. Menu
$menu = Invoke-RestMethod "$Base/restaurants/R001/menu"
Check "Menu retrieval for R001" ($menu.count -gt 0)

# 4. Add dish
$body = @{
    dish_id = "D0001"
    quantity = 1
} | ConvertTo-Json

$added = Invoke-RestMethod `
    -Uri "$Base/cart/items" `
    -Method Post `
    -Headers $Headers `
    -ContentType "application/json" `
    -Body $body

Check "Add D0001 to cart" ($added.items.Count -gt 0)

# 5. View cart
$cart = Invoke-RestMethod "$Base/cart" -Headers $Headers
Check "View cart" ($cart.items.Count -gt 0)

# 6. Preview order
$previewBody = @{
    city = "Bengaluru"
    delivery_address = "Smoke Test Address, Bengaluru"
} | ConvertTo-Json

$preview = Invoke-RestMethod `
    -Uri "$Base/orders/preview" `
    -Method Post `
    -Headers $Headers `
    -ContentType "application/json" `
    -Body $previewBody

Check "Order preview generated" ($null -ne $preview.confirmation_id)
Check "Order total calculated" ($preview.total -gt 0)

# 7. Place order
$orderBody = @{
    confirmation_id = $preview.confirmation_id
    confirm_high_value = $true
} | ConvertTo-Json

$order = Invoke-RestMethod `
    -Uri "$Base/orders" `
    -Method Post `
    -Headers $Headers `
    -ContentType "application/json" `
    -Body $orderBody

Check "Order placement" ($order.status -eq "PLACED")

# 8. Track order
$tracked = Invoke-RestMethod `
    -Uri "$Base/orders/$($order.order_id)" `
    -Headers $Headers

Check "Order tracking" ($tracked.status -eq "PLACED")

# 9. Cancel order
$cancelled = Invoke-RestMethod `
    -Uri "$Base/orders/$($order.order_id)/cancel" `
    -Method Post `
    -Headers $Headers

Check "Order cancellation" ($cancelled.status -eq "CANCELLED")

Write-Host "`n========== ALL SMOKE TESTS PASSED ==========" -ForegroundColor Green
Write-Host "Test Order ID: $($order.order_id)"
Write-Host "Test Order Total: Rs. $($order.total)"
