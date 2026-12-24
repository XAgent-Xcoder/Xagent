import { GithubOutlined } from '@ant-design/icons'
import type { ReactNode } from 'react'
import { ThemeToggle } from './ThemeToggle'

export const github = 'https://github.com/XAgent-Xcoder/Xagent'
function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/icon.png" width="34" height="34" alt="" />
      Xagent
    </a>
  )
}
export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className="bar wrap">
      <Brand />
      <nav aria-label="主导航">
        <a href="/#product">产品介绍</a>
        <a href="/#setup">快速开始</a>
        <a href="/#download">下载</a>
      </nav>
      <div className="actions">
        <a href={github} aria-label="GitHub">
          <GithubOutlined />
        </a>
        <ThemeToggle />
        {children}
      </div>
    </header>
  )
}
export function SiteFooter() {
  return (
    <footer className="bar wrap">
      <Brand />
      <nav>
        <a href={github}>GitHub</a>
        <a href="https://xcodex.vip/connect?editor=deepseek">连接指南</a>
        <a href="https://xcodex.vip">Xcoder 官网 ↗</a>
        <a href="/privacy">隐私政策</a>
      </nav>
    </footer>
  )
}
