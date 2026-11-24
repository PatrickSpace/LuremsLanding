# Authorized maintenance only: restore the operator's original group membership.
param(
  [Parameter(Mandatory=$true)][ValidateSet('add','remove')][string]$Action,
  [Parameter(Mandatory=$true)][string]$Operator
)
$ErrorActionPreference='Stop'
$group='Organization Management'
$checkpoint=Join-Path $PSScriptRoot '../../output/temporary-exchange-membership.json'
if ($Action -eq 'add') {
  $user=Get-User -Identity $operator -ErrorAction Stop
  if (-not $user.Guid) {throw 'Operator identity could not be verified.'}
  $members=@(Get-RoleGroupMember -Identity $group -ErrorAction Stop)
  $alreadyMember=[bool]($members | Where-Object {$_.Guid -eq $user.Guid})
  if (Test-Path $checkpoint) {
    $record=Get-Content $checkpoint -Raw | ConvertFrom-Json
    if ($record.OperatorGuid -ne $user.Guid.ToString()) {throw 'Unexpected membership checkpoint identity.'}
    if ($record.AddAttempted -and -not $record.Removed -and $alreadyMember) {throw 'Pending membership is present: preserve checkpoint and finish cleanup.'}
  }
  $record=[pscustomobject]@{OperatorGuid=$user.Guid.ToString();OriginallyMember=$alreadyMember;AddAttempted=$false;Added=$false;Removed=$false}
  if (-not $alreadyMember) {
    $record.AddAttempted=$true
    $record | ConvertTo-Json | Set-Content $checkpoint
    Add-RoleGroupMember -Identity $group -Member $operator -BypassSecurityGroupManagerCheck -Confirm:$false -ErrorAction Stop
    $record.Added=$true
  }
  $record | ConvertTo-Json | Set-Content $checkpoint
  [pscustomobject]@{OriginallyMember=$alreadyMember;TemporaryMembershipAdded=$record.Added} | ConvertTo-Json -Compress
} else {
  if (-not (Test-Path $checkpoint)) {throw 'No task checkpoint; refusing to remove an existing membership.'}
  $record=Get-Content $checkpoint -Raw | ConvertFrom-Json
  $resolvedOperator=Get-User -Identity $Operator -ErrorAction Stop
  if (-not $resolvedOperator.Guid -or $record.OperatorGuid -ne $resolvedOperator.Guid.ToString()) {throw 'Unexpected membership checkpoint identity.'}
  if ($record.OriginallyMember -or -not $record.AddAttempted) {
    [pscustomobject]@{OriginalMembershipPreserved=$true} | ConvertTo-Json -Compress
    return
  }
  $members=@(Get-RoleGroupMember -Identity $group -ErrorAction Stop)
  if ($members | Where-Object {$_.Guid.ToString() -eq $record.OperatorGuid}) {
    Remove-RoleGroupMember -Identity $group -Member $operator -BypassSecurityGroupManagerCheck -Confirm:$false -ErrorAction Stop
  }
  $remaining=@(Get-RoleGroupMember -Identity $group -ErrorAction Stop | Where-Object {$_.Guid.ToString() -eq $record.OperatorGuid})
  if ($remaining.Count) {throw 'Temporary operator membership is still present.'}
  $record.Removed=$true
  $record | ConvertTo-Json | Set-Content $checkpoint
  [pscustomobject]@{TemporaryMembershipRemoved=$true;MemberStillPresent=$false} | ConvertTo-Json -Compress
}
