# Xagent 服务端网页

前端位于 `apps/server/web/src`，使用 React、Ant Design 和 Vite。复用来源见 [UPSTREAM.md](web/UPSTREAM.md)。

## 视觉与布局

`theme.tsx` 保留系统偏好及手动切换。`brand.css` 定义页面样式，浅色操作色为 `#0959ed`，深色为 `#90b6ff`。组件主题在 `main.tsx` 配置。首页、设备页和隐私政策页共用 `SiteChrome.tsx`，窄屏保留登录、账号、主题和正文操作。隐私政策位于 `/privacy`，正文样式由 `brand.css` 的 `.policy` 定义。

首页在 `#setup`、`#download` 和 `#connect` 之间切换。下载入口读取本站各平台版本清单，缺失时展示项目链接。网页构建只依赖本仓。为适配独立构建，`images/` 保存主仓、Xagent-IOS、Xagent-Android 的 README 原始宣传图。首页通过 CSS 选取桌面、手机、灵动岛与审批画面，桌面侧栏覆盖当前产品图标。替换图片时复核原始尺寸和裁切位置。

## 账号与设备

网页第三方登录只展示服务端启用的 Google。邮箱验证码分两步，支持切换密码和本地账号模式。设备授权保留原有回跳。网页不改动服务端身份提供方配置。

设备按工作电脑和客户端分组，各组在线优先。点击设备可在抽屉查看版本或修改名称。账号菜单提供退出操作。网页不提供远程会话控制和撤权。
