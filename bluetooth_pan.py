"""Find the local IPv4 endpoint of an active Windows Bluetooth PAN."""
import ipaddress
import json
import subprocess


def addresses():
    # The interface description survives changes to the user's connection name.
    script = """
$addresses = foreach ($nic in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($nic.OperationalStatus -eq 'Up' -and ($nic.Description -match 'Bluetooth|BthPan')) {
        foreach ($entry in $nic.GetIPProperties().UnicastAddresses) {
            if ($entry.Address.AddressFamily -eq 'InterNetwork') { $entry.Address.ToString() }
        }
    }
}
ConvertTo-Json -Compress -InputObject @($addresses)
"""
    try:
        result = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', script],
                                capture_output=True, timeout=8, check=True,
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        ips = [ipaddress.IPv4Address(value) for value in json.loads(result.stdout)]
    except (OSError, ValueError, subprocess.SubprocessError):
        return []
    return [str(ip) for ip in ips if not (ip.is_loopback or ip.is_link_local or ip.is_unspecified)]
