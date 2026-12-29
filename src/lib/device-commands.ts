/**
 * Read-only commands that print a computer's specs as key=value lines.
 * `parseSpecs` in paste.ts reads the output. None of them print serial numbers.
 */

// Uses WMI rather than CIM so it also runs on the PowerShell 2 that shipped with Windows 7.
const windows = String.raw`$s = Get-WmiObject Win32_ComputerSystem
$p = @(Get-WmiObject Win32_Processor)
$model = $s.Model
if ($s.Manufacturer -match 'lenovo') { $model = (Get-WmiObject Win32_ComputerSystemProduct).Version }
"name=$($s.Manufacturer) $model"
"cpu=$($p[0].Name)"
"cores=$(($p | Measure-Object NumberOfCores -Sum).Sum)"
"arch=$(if ($p[0].Architecture -eq 12) {'arm64'} elseif ($p[0].DataWidth -eq 64) {'x86_64'} else {'x86'})"
"ramBytes=$($s.TotalPhysicalMemory)"
"chassis=$(@((Get-WmiObject Win32_SystemEnclosure).ChassisTypes)[0])"
if ($s.HypervisorPresent -or $p[0].VMMonitorModeExtensions) { "virtualization=true" }
$n = @(Get-WmiObject Win32_NetworkAdapter | Where-Object { $_.PNPDeviceID -like 'PCI*' -and $_.AdapterTypeID -eq 0 -and $_.Name -notmatch 'wi-?fi|wireless|wlan|802\.11|bluetooth' })
"ethernetPorts=$($n.Count)"
if (Get-Command Get-PhysicalDisk -ErrorAction SilentlyContinue) {
  Get-PhysicalDisk | Where-Object { $_.BusType -ne 'USB' } | ForEach-Object { "disk=$($_.MediaType) $($_.Size)" }
} else {
  Get-WmiObject Win32_DiskDrive | Where-Object { $_.InterfaceType -ne 'USB' } | ForEach-Object { "disk=Unknown $($_.Size)" }
}`;

const mac = String.raw`echo "name=Apple $(system_profiler SPHardwareDataType | sed -n 's/^ *Model Name: //p')"
echo "modelId=$(sysctl -n hw.model)"
echo "cpu=$(sysctl -n machdep.cpu.brand_string)"
echo "cores=$(sysctl -n hw.physicalcpu)"
echo "arch=$(uname -m)"
echo "ramBytes=$(sysctl -n hw.memsize)"
[ "$(sysctl -n kern.hv_support 2>/dev/null)" = 1 ] && echo "virtualization=true"
echo "ethernetPorts=$(networksetup -listallhardwareports | grep -c '^Hardware Port: Ethernet')"
for d in $(diskutil list | sed -n 's/^\/dev\/\(disk[0-9]*\) (internal, physical).*/\1/p; s/^\/dev\/\(disk[0-9]*\) (internal).*/\1/p'); do
  diskutil info "$d" | awk '/Solid State:/ {t = ($3 == "Yes") ? "SSD" : "HDD"} /Disk Size:|Total Size:/ {gsub(/\(/, ""); s = $5} END {print "disk=" t " " s}'
done`;

const linux = String.raw`d=/sys/class/dmi/id
if [ -r /proc/device-tree/model ]; then echo "name=$(tr -d '\0' < /proc/device-tree/model)"
elif grep -qi lenovo $d/sys_vendor 2>/dev/null; then echo "name=Lenovo $(cat $d/product_version)"
else echo "name=$(cat $d/sys_vendor $d/product_name 2>/dev/null | tr '\n' ' ')"; fi
[ -r $d/chassis_type ] && echo "chassis=$(cat $d/chassis_type)"
echo "cpu=$(LC_ALL=C lscpu | sed -n 's/^Model name: *//p' | head -n 1)"
echo "cores=$(lscpu -p=CORE,SOCKET | grep -v '^#' | sort -u | wc -l)"
if grep -qw lm /proc/cpuinfo; then echo "arch=x86_64"; else echo "arch=$(uname -m)"; fi
echo "ramBytes=$(awk '/^MemTotal/ {printf "%.0f", $2 * 1024}' /proc/meminfo)"
grep -qwE 'vmx|svm' /proc/cpuinfo && echo "virtualization=true"
n=0; for i in /sys/class/net/*; do
  if [ -e "$i/device" ] && [ ! -e "$i/wireless" ] && [ "$(cat "$i/type")" = 1 ]; then n=$((n + 1)); fi
done; echo "ethernetPorts=$n"
lsblk -bdno TYPE,ROTA,SIZE,TRAN,NAME | awk '$1 == "disk" && $4 != "usb" && $0 !~ /zram|boot/ {print "disk=" ($2 == 1 ? "HDD" : "SSD") " " $3}'`;

export const COMMANDS = {
  windows: { label: "Windows", app: "PowerShell", open: "Press the Windows key, type PowerShell and press Enter.", script: windows },
  mac: { label: "Mac", app: "Terminal", open: "Press Command and Space, type Terminal and press Return.", script: mac },
  linux: { label: "Linux", app: "a terminal", open: "Open a terminal, or connect over SSH.", script: linux },
};
export type System = keyof typeof COMMANDS;
