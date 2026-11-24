# Run in an authenticated Exchange Online PowerShell session, after authorization.
# Idempotent and fail closed: no Entra grants, mailbox reads or DNS changes.
param(
  [Parameter(Mandatory=$true)][guid]$ApplicationId,
  [Parameter(Mandatory=$true)][guid]$ServicePrincipalObjectId,
  [string]$AllowedMailbox = 'contacto@lurems.lat',
  [Parameter(Mandatory=$true)][string]$ExcludedMailbox
)
$ErrorActionPreference = 'Stop'
if ($AllowedMailbox -ne 'contacto@lurems.lat' -or $ExcludedMailbox -eq $AllowedMailbox) {
  throw 'Expected authorized Lurems mailbox and a different excluded mailbox.'
}
$mailbox = Get-EXOMailbox -Identity $AllowedMailbox -Properties ExternalDirectoryObjectId,PrimarySmtpAddress,RecipientTypeDetails
if ($mailbox.PrimarySmtpAddress.ToString() -ne $AllowedMailbox -or $mailbox.RecipientTypeDetails -notin @('UserMailbox','SharedMailbox')) {
  throw 'Mailbox identity must be reviewed before assigning access.'
}
$scopeName = 'LuremsLandingWelcomeMailbox'
$assignmentName = 'LuremsLandingWelcomeSend'
$filter = "PrimarySmtpAddress -eq 'contacto@lurems.lat'"
$principal = Get-ServicePrincipal -Identity $ServicePrincipalObjectId -ErrorAction SilentlyContinue
if (-not $principal) {
  $principal = New-ServicePrincipal -AppId $ApplicationId -ObjectId $ServicePrincipalObjectId -DisplayName 'LuremsLanding - Bienvenida Graph' -ErrorAction Stop
} elseif ($principal.AppId.ToString() -ne $ApplicationId.ToString()) {
  throw 'Existing Exchange service principal has another application ID.'
}
$scope = Get-ManagementScope -Identity $scopeName -ErrorAction SilentlyContinue
if (-not $scope) {
  $scope = New-ManagementScope -Name $scopeName -RecipientRestrictionFilter $filter -ErrorAction Stop
}
$members = @(Get-Recipient -RecipientPreviewFilter $scope.RecipientFilter)
if ($members.Count -ne 1 -or $members[0].PrimarySmtpAddress.ToString() -ne $AllowedMailbox) {
  throw 'Scope must contain exactly the authorized mailbox; existing scope was not modified.'
}
$assignment = Get-ManagementRoleAssignment -Identity $assignmentName -ErrorAction SilentlyContinue
if (-not $assignment) {
  New-ManagementRoleAssignment -Name $assignmentName -App $ServicePrincipalObjectId -Role 'Application Mail.Send' -CustomResourceScope $scopeName -ErrorAction Stop | Out-Null
}
# These assertions consider all RBAC assignments, not only the one created here.
$allowed = @(Test-ServicePrincipalAuthorization -Identity $ServicePrincipalObjectId -Resource $AllowedMailbox)
$excluded = @(Test-ServicePrincipalAuthorization -Identity $ServicePrincipalObjectId -Resource $ExcludedMailbox)
if (-not ($allowed | Where-Object { $_.RoleName -eq 'Application Mail.Send' -and $_.InScope -eq $true })) {
  throw 'Allowed mailbox authorization not confirmed.'
}
if ($excluded | Where-Object { $_.InScope -eq $true }) {
  throw 'Excluded mailbox has effective application access; review permissions before enabling.'
}
[pscustomobject]@{SendScopeMembers=$members.Count;AllowedMailboxInScope=$true;ExcludedMailboxInScope=$false} | ConvertTo-Json -Compress
