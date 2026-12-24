import { SiteFooter, SiteHeader } from './SiteChrome'

const CONTACT_EMAIL = 'contact@xcodex.vip'

type Section = { title: string; intro?: string; paragraphs?: string[]; items?: string[] }

const sections: Section[] = [
  {
    title: '我们收集的信息',
    intro: '我们只收集提供设备连接和通知服务所必需的信息。',
    items: [
      '账号信息：你登录时使用的 Xcoder 账号，包括邮箱地址和账号标识。你可以使用邮箱密码、邮箱验证码、Google 或 Apple 登录，具体以登录页显示的方式为准。',
      '设备信息：已连接设备的标识、名称、类型（工作电脑或客户端）、平台与版本、在线状态和最近连接时间。',
      '登录凭证：用于保持设备连接的访问凭证，以及浏览器登录会话使用的 Cookie。',
      '通知信息：为发送通知而保存的推送令牌（Apple 推送或 Google 推送）、通知偏好，以及任务的状态和时间，例如等待确认、已完成或失败。',
      '日志信息：为保障安全和排查故障而记录的运行日志。日志不包含密码、访问令牌和会话内容。',
    ],
  },
  {
    title: '我们如何使用信息',
    items: [
      '验证你的身份，让你在网页和各类客户端上登录 Xagent。',
      '让同一账号下的设备相互发现并建立连接。',
      '在设备之间转发已加密的数据。服务器只转发密文，不读取也不解密会话内容。',
      '按照你的通知设置发送任务通知和实时活动更新。推送内容只包含任务状态，不包含会话内容。',
      '保障服务安全并排查故障。',
    ],
  },
  {
    title: '我们如何共享信息',
    intro: '我们不会出售你的个人信息。我们仅在下列情况下与第三方共享信息：',
    items: [
      '账号与通知服务：登录通过 Xcoder 账号服务完成验证，通知通过 Apple 和 Google 的推送服务送达。这些服务会接收完成验证或投递所必需的信息。',
      '法律要求：法律法规要求，或为保护 Xagent 及其用户的安全和权利所必需时。',
    ],
  },
  {
    title: '信息存储与安全',
    paragraphs: [
      '设备之间的会话数据经过端到端加密，服务器只转发密文。',
      '我们仅在实现本政策所述目的所必需的期间内保留信息。',
      '互联网上的传输或存储方式无法保证绝对安全，请妥善保管你的账号和密码。',
    ],
  },
  {
    title: 'Xagent 的角色与内容责任',
    paragraphs: [
      'Xagent 不提供人工智能模型，也不生成任何内容。它的作用是让你的手机和其他设备发现并连接到你的工作电脑，方便你操作电脑上已经安装的工具。',
      '除了本政策“我们收集的信息”部分列出的内容，我们不处理你的其他数据。',
      '你在 Xagent 中看到的回复和结果，来自你在工作电脑上自行选择使用的工具和模型服务。使用哪种工具和模型由你决定，Xagent 不指定，也无法控制。这些工具和服务由各自的提供方运营，并受其自身的条款和隐私政策约束。',
      '这些工具生成的内容由相应的提供方和你负责。Xagent 无法控制或审查这些内容，也不对其准确性、完整性或适用性作出保证，法律另有规定的除外。',
    ],
  },
  {
    title: '你的选择与权利',
    items: [
      '你可以在设备上关闭 Xagent 的通知权限，或在客户端中调整通知设置。',
      '你可以随时退出登录。',
      '你可以通过文末的联系方式请求查阅、更正或删除你的个人信息，或注销账号。',
    ],
  },
  {
    title: '政策更新',
    paragraphs: ['我们可能更新本政策。更新后的政策会发布在本页面并标明更新日期。'],
  },
]

export function PrivacyPage({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <SiteHeader>
        <a className="login-link" href={signedIn ? '/app/remote' : '/app/login'}>
          {signedIn ? '我的设备' : '登录'}
        </a>
      </SiteHeader>
      <main>
        <article className="policy">
          <h1>隐私政策</h1>
          <p>本隐私政策说明 Xagent（以下简称“我们”）在你使用本网站、账号登录和设备连接服务时如何处理你的信息。</p>
          <p className="updated">更新日期：2026 年 12 月 24 日</p>
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {section.intro && <p>{section.intro}</p>}
              {section.paragraphs?.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {section.items && (
                <ul>
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <section>
            <h2>联系我们</h2>
            <p>
              如你对本政策或个人信息处理有疑问，请发送邮件至{' '}
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>。
            </p>
          </section>
        </article>
      </main>
      <SiteFooter />
    </>
  )
}
