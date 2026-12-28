# Downloads official COE bidding results from data.gov.sg into data\coe_results.csv
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$datasetId = "d_69b3380ad7e51aff3a7dcc84eba52b8a"
$baseUrl = "https://data.gov.sg/api/action/datastore_search?resource_id=$datasetId"
$limit = 1000
$offset = 0
$records = @()

do {
    $response = Invoke-RestMethod -Uri "$baseUrl&limit=$limit&offset=$offset"
    if ($response.result) { $result = $response.result } else { $result = $response }
    $batch = @($result.records)
    $records += $batch
    $offset += $limit
    Write-Host "Downloaded $($records.Count) rows..."
    if ($batch.Count -eq $limit) { Start-Sleep -Seconds 5 }
} while ($batch.Count -eq $limit)

if ($records.Count -lt 100) {
    throw "Only $($records.Count) rows returned. Existing file left unchanged."
}

function ToNumber($value) { [int](("$value") -replace "[,\s]", "") }

$rows = $records | ForEach-Object {
    [pscustomobject]@{
        month         = $_.month
        bidding_no    = ToNumber $_.bidding_no
        category      = ($_.vehicle_class -replace "Category\s*", "").Trim()
        quota         = ToNumber $_.quota
        bids_success  = ToNumber $_.bids_success
        bids_received = ToNumber $_.bids_received
        premium       = ToNumber $_.premium
    }
} | Sort-Object month, bidding_no, category

$dataFolder = Join-Path $PSScriptRoot "data"
if (-not (Test-Path $dataFolder)) { New-Item -ItemType Directory -Path $dataFolder | Out-Null }
$outFile = Join-Path $dataFolder "coe_results.csv"
$rows | Export-Csv -Path $outFile -NoTypeInformation -Encoding ASCII

$latest = $rows[-1]
Write-Host "Saved $($rows.Count) rows to $outFile"
Write-Host "Latest round: $($latest.month), bidding $($latest.bidding_no)"
