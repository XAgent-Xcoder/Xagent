import { ArrowRightOutlined, CheckOutlined, CopyOutlined, DownloadOutlined, LockOutlined } from '@ant-design/icons'
import { QRCode } from 'antd'
import { useEffect, useState } from 'react'
import { github, SiteFooter, SiteHeader } from './SiteChrome'
import sync from './images/cross-device-sync.png'
import activity from './images/ios-live-activity.jpg'
import android from './images/android-execution-and-delivery.png'

const repository = github + '.git'
const steps = ['安装桌面插件', '下载手机端', '连接设备']
const stepHashes = ['#setup', '#download', '#connect']

function Download({ platform }: { platform: 'ios' | 'android' }) {
  const [release, setRelease] = useState<{ version: string; url: string } | null>()
  const ios = platform === 'ios'
  useEffect(() => {
    const controller = new AbortController()
    fetch('/' + platform + '/latest.json', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return null
        const data = await response.json()
        if (ios ? !data.appStoreUrl?.startsWith('https://') : !data.downloadUrl) return null
        return {
          version: data.version,
          url: ios ? data.appStoreUrl : window.location.origin + '/android/latest.apk',
        }
      })
      .then(setRelease)
      .catch(() => {
        if (!controller.signal.aborted) setRelease(null)
      })
    return () => controller.abort()
  }, [platform, ios])
  return (
    <div className="release">
      {release && (
        <div className="qr">
          <QRCode value={release.url} size={112} bordered={false} bgColor="#fff" color="#111" />
        </div>
      )}
      <div>
        <strong>
          {ios ? 'iOS' : 'Android'} {release?.version && ' v' + release.version}
        </strong>
        {release ? (
          <a href={release.url} download={ios ? undefined : 'xagent.apk'}>
            {ios ? '前往 App Store ↗' : '下载 APK ↓'}
          </a>
        ) : release === undefined ? (
          <p>加载中…</p>
        ) : (
          <p>
            暂无下载地址 · <a href={github + (ios ? '-IOS' : '-Android')}>查看项目 ↗</a>
          </p>
        )}
      </div>
    </div>
  )
}

function Setup() {
  const [hash, setHash] = useState(window.location.hash)
  const [status, setStatus] = useState('')
  const step = Math.max(0, stepHashes.indexOf(hash))
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    if (stepHashes.includes(window.location.hash)) document.getElementById('setup')?.scrollIntoView()
    if (window.location.hash === '#product') document.getElementById('product')?.scrollIntoView()
    return () => window.removeEventListener('hashchange', update)
  }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(repository)
      setStatus('已复制')
    } catch {
      setStatus('请手动复制仓库地址')
    }
  }
  return (
    <section className="setup wrap" id="setup">
      <span id="download" />
      <span id="connect" />
      <h2>
        连接你的第一台电脑<em>。</em>
      </h2>
      <div className="guide">
        <nav aria-label="接入步骤">
          {steps.map((title, i) => (
            <a key={title} href={stepHashes[i]} aria-current={step === i ? 'step' : undefined}>
              <span>0{i + 1}</span>
              {title}
            </a>
          ))}
        </nav>
        <div className="instructions">
          {step === 0 ? (
            <>
              <p>在 DSH 插件管理中，通过 Git 地址安装 Xagent，然后重启 DSH。</p>
              <button className="address" onClick={copy} aria-label="复制仓库地址">
                <code>{repository}</code>
                {status === '已复制' ? <CheckOutlined /> : <CopyOutlined />}
              </button>
              <small role="status">{status}</small>
              <a href={github + '#安装-dsh-插件'}>查看安装指南 ↗</a>
            </>
          ) : step === 1 ? (
            <div className="downloads">
              <Download platform="ios" />
              <Download platform="android" />
            </div>
          ) : (
            <ol>
              <li>在电脑的 Xagent 插件中登录账号。</li>
              <li>在手机上登录同一账号，选择工作电脑。</li>
              <li>打开工作区，选择已有会话继续。</li>
            </ol>
          )}
        </div>
      </div>
    </section>
  )
}

export function HomePage({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <SiteHeader>
        <a className="login-link" href={signedIn ? '/app/remote' : '/app/login'}>
          {signedIn ? '我的设备' : '登录'}
        </a>
      </SiteHeader>
      <main>
        <section className="hero sky">
          <h1>
            离开电脑，继续工作<em>。</em>
          </h1>
          <p>在手机或另一台电脑上，继续你的 Claude Code、Codex 和 DSH 会话。</p>
          <div className="ctas">
            <a className="primary" href={signedIn ? '/app/remote' : '#setup'}>
              {signedIn ? '我的设备' : '开始使用'} <ArrowRightOutlined />
            </a>
            <a href="#download">
              <DownloadOutlined /> 下载客户端
            </a>
          </div>
          <div className="demo" role="img" aria-label="DSH 工作电脑上的 Xagent 插件与手机端的命令审批界面">
            <div className="desktop">
              <img src={sync} alt="" />
              <img className="product-mark" src="/icon.png" alt="" />
            </div>
            <div className="phone">
              <img src={sync} alt="" />
            </div>
          </div>
        </section>
        <section id="product" className="feature wrap">
          <div>
            <h2>
              需要你时，
              <br />
              手机会提醒。
            </h2>
            <p>查看任务进度，在手机上确认下一步操作。</p>
            <a href="#download">
              下载手机端 <ArrowRightOutlined />
            </a>
          </div>
          <div className="screens">
            <div className="island">
              <img src={activity} loading="lazy" alt="iPhone 灵动岛显示待审批" />
            </div>
            <div className="approval">
              <img src={android} loading="lazy" alt="Android 上查看改动并批准运行测试" />
            </div>
          </div>
        </section>
        <Setup />
        <section className="security sky">
          <LockOutlined />
          <h2>工作留在你的电脑上。</h2>
          <p>Agent 在电脑上执行，会话数据端到端加密。</p>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
