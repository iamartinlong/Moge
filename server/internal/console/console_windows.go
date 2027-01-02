//go:build windows

package console

import (
	"strings"
	"syscall"
	"unsafe"
)

var (
	kernel32                  = syscall.NewLazyDLL("kernel32.dll")
	user32                    = syscall.NewLazyDLL("user32.dll")
	procGetConsoleProcessList = kernel32.NewProc("GetConsoleProcessList")
	procMessageBoxW           = user32.NewProc("MessageBoxW")
)

// IsDoubleClickLaunch 判断进程是否由资源管理器双击等方式单独创建了控制台。
// 从 cmd/PowerShell、测试脚本或后台服务启动时控制台进程数不为 1，返回 false。
func IsDoubleClickLaunch() bool {
	var pids [8]uint32
	n, _, _ := procGetConsoleProcessList.Call(
		uintptr(unsafe.Pointer(&pids[0])),
		uintptr(len(pids)),
	)
	return n == 1
}

// ShowError 在双击启动失败时弹出系统消息框，避免控制台窗口一闪而过。
func ShowError(title, message string) {
	if !IsDoubleClickLaunch() {
		return
	}
	t, err := syscall.UTF16PtrFromString(title)
	if err != nil {
		return
	}
	normalized := strings.ReplaceAll(strings.ReplaceAll(message, "\r\n", "\n"), "\n", "\r\n")
	m, err := syscall.UTF16PtrFromString(normalized)
	if err != nil {
		return
	}
	const mbOK, mbIconError = 0x00000000, 0x00000010
	procMessageBoxW.Call(
		0,
		uintptr(unsafe.Pointer(m)),
		uintptr(unsafe.Pointer(t)),
		uintptr(mbOK|mbIconError),
	)
}
