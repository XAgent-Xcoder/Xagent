import { ArrowRightOutlined, CheckOutlined, CopyOutlined, DesktopOutlined, MobileOutlined, LockOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { SiteFooter } from './SiteFooter'
import { ThemeToggle } from './ThemeToggle'

const repository = 'https://github.com/XAgent-Xcoder/Xagent.git'

export function HomePage() {
  const [panel, setPanel] = useState<'install' | 'pair'>('install')
  const [copyStatus, setCopyStatus] = useState('')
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
          <div className="xa-switch" aria-label="接入步骤">{(['install', 'pair'] as const).map((item, index) =>
            <button key={item} type="button" aria-pressed={panel === item} onClick={() => setPanel(item)}>{index === 0 ? '安装插件' : '连接设备'}</button>)}</div>
          {panel === 'install' ? <>
            <p>打开 DSH 插件管理，使用以下 Git 仓库地址安装 Xagent，然后重启 DSH。</p>
            <div className="xa-address"><code>{repository}</code><button type="button" aria-label="复制仓库地址" onClick={() => void copyAddress()}>{copyStatus === '已复制' ? <CheckOutlined /> : <CopyOutlined />}</button></div>
            <small role="status">{copyStatus}</small>
          </> : <ol><li>在 DSH 的 Xagent 插件中登录 Xcodex 账号。</li><li>在手机上登录同一账号，选择工作电脑。</li><li>打开工作区，选择已有会话继续。</li></ol>}
        </div>
      </section>
      <p className="xa-security"><LockOutlined /> Agent 在工作电脑上执行，设备间的会话数据采用端到端加密。</p>
    </main>
    <SiteFooter />
  </div>
}
