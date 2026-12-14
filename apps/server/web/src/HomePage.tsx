import { ArrowRightOutlined, CheckOutlined, CopyOutlined, DesktopOutlined, DownloadOutlined, LockOutlined, MobileOutlined } from '@ant-design/icons'
import { QRCode } from 'antd'
import { useEffect, useState } from 'react'
import { SiteFooter } from './SiteFooter'
import { ThemeToggle } from './ThemeToggle'

const repository = 'https://github.com/XAgent-Xcoder/Xagent.git'
const androidDownloadPath = '/android/latest.apk'

interface AndroidRelease {
  version?: string
  build?: number
  notes?: string
  downloadUrl: string
}

export function HomePage() {
  const [panel, setPanel] = useState<'install' | 'download' | 'pair'>('install')
  const [copyStatus, setCopyStatus] = useState('')
  const [androidState, setAndroidState] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [androidRelease, setAndroidRelease] = useState<AndroidRelease | null>(null)

  useEffect(() => {
    let alive = true
    void fetch('/android/latest.json')
      .then(async response => {
        if (!response.ok) return null
        return await response.json() as AndroidRelease
      })
      .then(data => {
        if (!alive) return
        if (data?.downloadUrl) {
          setAndroidRelease(data)
          setAndroidState('ready')
        } else {
          setAndroidState('unavailable')
        }
      })
      .catch(() => {
        if (alive) setAndroidState('unavailable')
      })
    return () => { alive = false }
  }, [])

  const androidQrUrl = typeof window !== 'undefined' ? `${window.location.origin}${androidDownloadPath}` : androidDownloadPath

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(repository)
      setCopyStatus('已复制')
    } catch {
      setCopyStatus('请选择并复制下方地址')
    }
  }
  return <div className="xa-site">
    <header className="xa-nav">
      <a className="xa-wordmark" href="/"><img src="/icon.png" alt="" />Xagent</a>
      <nav aria-label="主导航"><a href={repository.slice(0, -4)}>GitHub</a><ThemeToggle /><a className="xa-nav-login" href="/app/login">登录</a></nav>
    </header>
    <main className="xa-main">
      <section className="xa-hero">
        <div className="xa-intro">
          <h1>电脑上运行，<br /><em>手机上继续。</em></h1>
          <p>从手机打开电脑上的 Claude Code、Codex 或 DSH 会话，查看工具调用，接着发下一条消息。</p>
          <a className="xa-primary" href="/app/remote">打开我的设备 <ArrowRightOutlined /></a>
        </div>
        <figure className="xa-demo" aria-label="跨设备会话示意">
          <figcaption><span><DesktopOutlined /> 工作电脑</span><small>会话示意</small></figcaption>
          <div className="xa-terminal"><small>Codex</small><strong>调整登录页布局</strong><code><b>›</b> 检查窄屏下的表单间距</code><code><b>✓</b> 已更新 LoginPanel.tsx</code></div>
          <div className="xa-mobile"><span><MobileOutlined /> 手机端</span><strong>调整登录页布局</strong><p>继续检查深色模式。</p></div>
        </figure>
      </section>
      <section className="xa-setup" aria-labelledby="setup-heading">
        <div><h2 id="setup-heading">连接工作电脑</h2><p>在电脑上配置一次，即可从手机访问。</p></div>
        <div className="xa-guide">
          <div className="xa-switch" aria-label="接入步骤">{([
            ['install', '安装插件'],
            ['download', '下载手机端'],
            ['pair', '连接设备'],
          ] as const).map(([item, label]) =>
            <button key={item} type="button" aria-pressed={panel === item} onClick={() => setPanel(item)}>{label}</button>)}</div>
          {panel === 'install' ? <>
            <p>打开 DSH 插件管理，使用以下 Git 仓库地址安装 Xagent，然后重启 DSH。</p>
            <div className="xa-address"><code>{repository}</code><button type="button" aria-label="复制仓库地址" onClick={() => void copyAddress()}>{copyStatus === '已复制' ? <CheckOutlined /> : <CopyOutlined />}</button></div>
            <small role="status">{copyStatus}</small>
          </> : panel === 'download' ? <div className="xa-download">
            {androidState === 'ready' ? <>
              <div className="xa-qr-box" aria-label="Android 客户端下载二维码">
                <QRCode value={androidQrUrl} size={140} bordered={false} color="#142239" bgColor="#ffffff" />
              </div>
              <div className="xa-download-meta">
                <strong>Android 客户端{androidRelease?.version ? ` v${androidRelease.version}` : ''}</strong>
                <p>使用手机相机或浏览器扫码下载安装 APK；若已在手机上访问本页，可直接点击下载。</p>
                <a className="xa-download-btn" href={androidDownloadPath} download="xagent.apk"><DownloadOutlined /> 下载 Android 安装包</a>
              </div>
            </> : androidState === 'loading' ? <p>正在加载 Android 客户端下载地址…</p> : <p>暂未配置 Android 安装包下载地址，请稍后再试或联系管理员。</p>}
          </div> : <ol><li>在 DSH 的 Xagent 插件中登录 Xcodex 账号。</li><li>在手机上登录同一账号，选择工作电脑。</li><li>打开工作区，选择已有会话继续。</li></ol>}
        </div>
      </section>
      <p className="xa-security"><LockOutlined /> Agent 在工作电脑上执行，设备间的会话数据采用端到端加密。</p>
    </main>
    <SiteFooter />
  </div>
}
