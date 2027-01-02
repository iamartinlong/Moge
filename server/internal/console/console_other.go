//go:build !windows

package console

// IsDoubleClickLaunch 仅在 Windows 控制台场景下用于判断 Explorer 双击启动。
func IsDoubleClickLaunch() bool {
	return false
}

// ShowError 在非 Windows 平台不弹窗，错误信息已输出到 stderr。
func ShowError(_, _ string) {}
