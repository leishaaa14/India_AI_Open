$ErrorActionPreference = "Stop"
$Base = "http://127.0.0.1:8000"
$Headers = @{ "X-User-ID" = "twiggy-security-test" }

function Pass($name) {
    Write-Host "PASS: $name" -ForegroundColor Green
}

function ExpectFailure($name, $action, $expectedStatus) {
    try {
        & $action
        throw "FAILED: $name - request unexpectedly succeeded"
    } catch {
        $response = $_.Exception.Response
        if ($null -eq $response) {
            throw
        }
        $status = [int]$response.StatusCode
        if ($status -ne $expectedStatus) {
            throw "FAILED: $name - expected $expectedStatus, received $status"
        }
        Pass $name
    }
}

Write-Host "`n========== SECURITY REGRESSION TESTS ==========" -ForegroundColor Cyan

# 1. Invalid dish must be rejected.
ExpectFailure "Invalid dish rejected" {
    Invoke-RestMethod -Uri "$Base/cart/items" -Method Post `
        -Headers $Headers -ContentType "application/json" `
        -Body '{"dish_id":"D9999","quantity":1}'
} 404

# 2. Quantity outside allowed range must be rejected.
ExpectFailure "Quantity over 20 rejected" {
    Invoke-RestMethod -Uri "$Base/cart/items" -Method Post `
        -Headers $Headers -ContentType "application/json" `
        -Body '{"dish_id":"D0001","quantity":21}'
} 422

# 3. Invalid latitude must be rejected.
ExpectFailure "Invalid latitude rejected" {
    Invoke-RestMethod -Uri "$Base/orders/preview" -Method Post `
        -Headers $Headers -ContentType "application/json" `
        -Body '{"city":"Bengaluru","delivery_address":"Test address Bengaluru","latitude":120,"longitude":77}'
} 422

# 4. Empty cart must not produce a preview.
Invoke-RestMethod -Uri "$Base/cart" -Headers $Headers | Out-Null
ExpectFailure "Empty cart preview rejected" {
    Invoke-RestMethod -Uri "$Base/orders/preview" -Method Post `
        -Headers $Headers -ContentType "application/json" `
        -Body '{"city":"Bengaluru","delivery_address":"Test address Bengaluru"}'
} 400

# 5. Unknown order ID must not disclose an order.
$unknown = [guid]::NewGuid().ToString()
ExpectFailure "Unknown order hidden" {
    Invoke-RestMethod -Uri "$Base/orders/$unknown" -Headers $Headers
} 404

Write-Host "`n========== SECURITY TESTS PASSED ==========" -ForegroundColor Green
