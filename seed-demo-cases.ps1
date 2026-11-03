<#
  Puts 3 synthetic review cases on Kafka (review.requested.v1), as the orchestrator would, so the UI has something to work on.
  Needs the Docker stack from the repo root (container sanction-kafka). Run again for 3 more cases.
    .\seed-demo-cases.ps1
  NOTE: the real orchestrator does not know these payments. It dead-letters the decision and never answers, so the UI shows
  NO_RESPONSE after 60 s. Use these cases to try claim / release / the forms; cases from real payments get APPLIED.
#>
$ErrorActionPreference = 'Stop'
$run = [guid]::NewGuid().ToString('N').Substring(0, 8).ToUpper()
$now = (Get-Date).ToUniversalTime()

$samples = @(
    @{ tier = 'L3'; priority = 'HIGH'; floors = @('G-01'); debtor = 'GLOBAL TRADING CORP'; creditor = 'NORTHERN SEA SHIPPING LLC'; value = '92500.00'; cur = 'USD';
       text = 'Creditor name is close to a listed vessel operator'; matched = 'NORTHERN SEA'; entry = 'GAZ-ENT-0042'; rec = 'RECOMMEND_BLOCK';
       summary = 'The creditor name closely matches a listed vessel operator and the amount is high. No other identifier agrees.'; rfi = $null; dueH = 4 },
    @{ tier = 'L3'; priority = 'NORMAL'; floors = @('G-03'); debtor = 'ACME IMPORTS LTD'; creditor = 'AL-SAFA FREIGHT FORWARDERS FZE'; value = '18450.00'; cur = 'USD';
       text = 'Location word TEHRAN found in Field 70'; matched = 'TEHRAN'; entry = 'GAZ-CITY-TEHRAN'; rec = 'RECOMMEND_RFI';
       summary = 'Tehran Street in Dubai appears as a routing hub in Field 70. No listed party, BIC or country.';
       rfi = 'Please provide the commercial invoice and bill of lading for container 4021.'; dueH = 20 },
    @{ tier = 'QA'; priority = 'NORMAL'; floors = @(); debtor = 'PRIYA TEXTILES PVT LTD'; creditor = 'LOTUS EXPORTS LLP'; value = '1250.00'; cur = 'INR';
       text = 'Sampled for quality assurance after an automatic release'; matched = 'LOTUS'; entry = 'GAZ-ENT-0007'; rec = 'RECOMMEND_RELEASE';
       summary = 'Released automatically; the name hit was a weak partial match. Sampled for a second look.'; rfi = $null; dueH = 48 }
)

$i = 0
foreach ($s in $samples) {
    $i++
    $suffix = "$run$i"
    $paymentId = "pay_DEMO$suffix"
    $event = [ordered]@{
        event_id = [guid]::NewGuid().ToString(); event_type = 'ReviewRequested'; event_version = 1
        correlation_id = $paymentId; causation_id = [guid]::NewGuid().ToString(); payment_id = $paymentId
        screening_request_id = "req_DEMO$suffix"; producer = 'sanction-orchestrator@1.0.0'
        timestamp = $now.ToString('yyyy-MM-ddTHH:mm:ss.fffZ'); schema_version = '1.0.0'
        trace_context = @{ traceparent = '00-394bc4ee3c7ab02d14bc67fd0d2b0973-14f294afe8031ca1-01' }
        payload = [ordered]@{
            case_id = "case_DEMO$suffix"; tier = $s.tier; priority = $s.priority; payment_version = 6; source_system = 'MOCK'
            txn_ref = "MT26DEMO$suffix"; format = 'MT103'; amount = @{ value = $s.value; currency = $s.cur }
            parties = @{ debtor = $s.debtor; creditor = $s.creditor }
            reasons = @(@{ code = 'S2-R04'; text = $s.text }); screening_outcome = 'POTENTIAL_MATCH'; floors = $s.floors; alert_score = 0.3
            ai_summary_ref = 'demo'
            case_pack = [ordered]@{
                summary = $s.summary; recommendation = $s.rec
                cited_clauses = @(@{ clause_id = 'SCP-6.2'; text = '(synthetic) A place word that is part of a street name is not by itself a sanctioned location.' })
                draft_rfi = $s.rfi; draft_notice = $null
            }
            hits = @(@{ rule_id = 'S2-R04'; field_path = '70'; matched_text = $s.matched; watchlist_entry_id = $s.entry })
            due_at = $now.AddHours($s.dueH).ToString('yyyy-MM-ddTHH:mm:ss.000Z')
        }
    }
    # key:value so the message is keyed by payment_id, like the orchestrator does
    $line = "$paymentId`:" + ($event | ConvertTo-Json -Depth 8 -Compress)
    $line | docker exec -i sanction-kafka /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic review.requested.v1 --property parse.key=true --property key.separator=:
    if ($LASTEXITCODE) { throw 'could not publish: is the sanction-kafka container running?' }
    Write-Host "published $($s.tier) case_DEMO$suffix"
}
