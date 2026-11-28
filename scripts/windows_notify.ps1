param(
    [string]$Title = "Aura Vault • Recordatorio de Actualización",
    [string]$Message = "Hoy es día 15 o fin de mes: Recuerda actualizar tus cuentas bancarias, extractos e inversiones.",
    [string]$IconPath = ""
)

if (-not $IconPath) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    $projectRoot = Split-Path -Parent $scriptDir
    $candidate = Join-Path $projectRoot "frontend\assets\icon.png"
    if (Test-Path $candidate) { $IconPath = $candidate }
}

$appId = "AuraVault.Desktop.App"

try {
    # Registrar AUMID propio de Aura Vault en HKCU (sin permisos de admin) para mostrar nombre e icono de la app
    $regPath = "HKCU:\Software\Classes\AppUserModelId\$appId"
    if (-not (Test-Path $regPath)) {
        New-Item -Path $regPath -Force | Out-Null
    }
    Set-ItemProperty -Path $regPath -Name "DisplayName" -Value "Aura Vault" -Force
    Set-ItemProperty -Path $regPath -Name "ShowInSettings" -Value 1 -Type DWord -Force
    if ($IconPath -and (Test-Path $IconPath)) {
        Set-ItemProperty -Path $regPath -Name "IconUri" -Value $IconPath -Force
    }
} catch {
    # Si fallara el registro, continuar igualmente
}

try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = "WindowsRuntime"] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = "WindowsRuntime"] | Out-Null

    $safeTitle = [System.Security.SecurityElement]::Escape($Title)
    $safeMsg = [System.Security.SecurityElement]::Escape($Message)

    $imgXml = ""
    if ($IconPath -and (Test-Path $IconPath)) {
        $fileUri = ([System.Uri]$IconPath).AbsoluteUri
        $safeUri = [System.Security.SecurityElement]::Escape($fileUri)
        $imgXml = "<image placement=`"appLogoOverride`" hint-crop=`"circle`" src=`"$safeUri`"/>"
    }

    $xmlString = @"
<toast>
    <visual>
        <binding template="ToastGeneric">
            $imgXml
            <text>$safeTitle</text>
            <text>$safeMsg</text>
        </binding>
    </visual>
</toast>
"@

    $xmlDoc = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xmlDoc.LoadXml($xmlString)

    $toast = New-Object Windows.UI.Notifications.ToastNotification $xmlDoc
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
    $notifier.Show($toast)
    Write-Output "SUCCESS"
} catch {
    # Fallback a System.Windows.Forms.NotifyIcon
    try {
        Add-Type -AssemblyName System.Windows.Forms
        Add-Type -AssemblyName System.Drawing
        $notify = New-Object System.Windows.Forms.NotifyIcon
        $icoCandidate = if ($IconPath) { $IconPath -replace '\.png$', '.ico' } else { "" }
        if ($icoCandidate -and (Test-Path $icoCandidate)) {
            $notify.Icon = New-Object System.Drawing.Icon($icoCandidate)
        } else {
            $notify.Icon = [System.Drawing.SystemIcons]::Information
        }
        $notify.BalloonTipTitle = $Title
        $notify.BalloonTipText = $Message
        $notify.Visible = $true
        $notify.ShowBalloonTip(8000)
        Start-Sleep -Seconds 5
        $notify.Dispose()
        Write-Output "FALLBACK_SUCCESS"
    } catch {
        Write-Error $_.Exception.Message
    }
}
