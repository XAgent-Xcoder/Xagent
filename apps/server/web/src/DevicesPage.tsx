import { Alert, Button, Drawer, Dropdown, Input, Spin } from 'antd'
import {
  DesktopOutlined,
  DownOutlined,
  EllipsisOutlined,
  MobileOutlined,
  ReloadOutlined,
  CopyOutlined,
} from '@ant-design/icons'
import { SiteFooter, SiteHeader } from './SiteChrome'
import { useCallback, useEffect, useState } from 'react'
import { api, RequestError, type Device, type DeviceList } from './api'

function platformName(platform: string) {
  return (
    (
      { darwin: 'macOS', win32: 'Windows', linux: 'Linux', ios: 'iOS', android: 'Android' } as Record<
        string,
        string
      >
    )[platform] ?? platform
  )
}
export function DevicesPage({ account, onSignedOut }: { account: string; onSignedOut: () => void }) {
  const [result, setResult] = useState<DeviceList>()
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState('')
  const [selected, setSelected] = useState<string>()
  const [renameError, setRenameError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const renaming = result?.items.find((item) => item.deviceId === selected)
  const [newName, setNewName] = useState('')
  const [savingName, setSavingName] = useState(false)
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api<DeviceList>('/account/devices')
      setResult(data)
      setUpdated(new Date().toLocaleTimeString('zh-CN'))
    } catch (err) {
      if (err instanceof RequestError && err.status === 401) onSignedOut()
      else setError(err instanceof Error ? err.message : '加载失败，请重试。')
    } finally {
      setLoading(false)
    }
  }, [onSignedOut])
  async function submitRename() {
    if (!renaming || savingName || newName.trim() === renaming.name) return
    const name = newName.trim()
    if (!name) {
      setRenameError('设备名称不能为空')
      return
    }
    setSavingName(true)
    setRenameError('')
    try {
      await api(`/devices/${encodeURIComponent(renaming.deviceId)}/name`, { name })
      setSelected(undefined)
      await load()
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : '改名失败，请重试。')
    } finally {
      setSavingName(false)
    }
  }
  useEffect(() => {
    void load()
  }, [load])
  async function logout() {
    setLoggingOut(true)
    try {
      await api('/auth/logout', {})
      onSignedOut()
    } catch (err) {
      setError(err instanceof Error ? err.message : '退出失败，请重试。')
    } finally {
      setLoggingOut(false)
    }
  }
  const devices = [...(result?.items ?? [])].sort((a, b) => Number(b.online) - Number(a.online))
  return (
    <>
      <SiteHeader>
        <Dropdown
          trigger={['click']}
          menu={{
            items: [
              { key: 'account', label: account, disabled: true },
              { key: 'logout', label: '退出登录', disabled: loggingOut, onClick: logout },
            ],
          }}
        >
          <button className="account" aria-label="账号菜单">
            <span>{account.slice(0, 1).toUpperCase()}</span>
            <DownOutlined />
          </button>
        </Dropdown>
      </SiteHeader>
      <main className="devices wrap">
        <div className="bar">
          <div>
            <h1>
              我的设备<em>.</em>
            </h1>
            {result && (
              <p>
                {devices.filter((d) => d.online).length} 台在线，共 {devices.length} 台设备
              </p>
            )}
          </div>
          <Button type="text" icon={<ReloadOutlined />} onClick={load} loading={loading}>
            刷新
          </Button>
        </div>
        {error && <Alert role="alert" type="error" message={error} />}
        {loading && !result && <Spin />}
        {result && !devices.length && (
          <section className="empty">
            <h2>连接你的第一台电脑</h2>
            <p>在电脑上安装 Xagent 插件，登录同一账号后，设备就会出现在这里。</p>
            <a href="/#setup">查看安装指南 →</a>
          </section>
        )}
        {(['host', 'client'] as const).map((role) => {
          const group = devices.filter((d) => d.role === role)
          return (
            group.length > 0 && (
              <section key={role}>
                <h2>{role === 'host' ? '工作电脑' : '客户端'}</h2>
                {group.map((d) => (
                  <button
                    className="device"
                    key={d.deviceId}
                    onClick={() => {
                      setSelected(d.deviceId)
                      setNewName(d.name)
                      setRenameError('')
                    }}
                  >
                    {['ios', 'android'].includes(d.platform.toLowerCase()) ? (
                      <MobileOutlined />
                    ) : (
                      <DesktopOutlined />
                    )}
                    <span>
                      <strong>{d.name}</strong>
                      <small>
                        {platformName(d.platform)}
                        {role === 'host' ? ' · Host' : ''}
                      </small>
                    </span>
                    <span className={d.online ? 'online' : 'offline'}>{d.online ? '在线' : '离线'}</span>
                    <EllipsisOutlined />
                  </button>
                ))}
              </section>
            )
          )
        })}
        {result && (
          <div className="service">
            <span>服务地址</span>
            <button
              aria-label="复制服务地址"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(result.serverUrl)
                  setCopyStatus('已复制')
                } catch {
                  setCopyStatus('请手动复制')
                }
              }}
            >
              {result.serverUrl} <CopyOutlined />
            </button>
            <span role="status">{copyStatus}</span>
            <span>更新于 {updated}</span>
          </div>
        )}
      </main>
      <Drawer
        title="设备详情"
        open={!!renaming}
        onClose={() => {
          if (!savingName) setSelected(undefined)
        }}
      >
        {renaming && (
          <>
            <p>
              {platformName(renaming.platform)} · {renaming.role === 'host' ? '工作电脑' : '客户端'} ·{' '}
              {renaming.online ? '在线' : '离线'}
            </p>
            <p>
              {renaming.role === 'host' ? '插件' : '客户端'}版本　{renaming.clientVersion || '—'}
            </p>
            <p>Harness 版本　{renaming.harnessVersion || '—'}</p>
            <label htmlFor="device-name">设备名称</label>
            <Input
              id="device-name"
              value={newName}
              disabled={savingName}
              maxLength={80}
              onChange={(e) => setNewName(e.target.value)}
              onPressEnter={submitRename}
            />
            {renameError && <Alert type="error" message={renameError} />}
            <Button
              type="primary"
              style={{ marginTop: 16 }}
              loading={savingName}
              onClick={submitRename}
              disabled={newName.trim() === renaming.name}
            >
              保存名称
            </Button>
          </>
        )}
      </Drawer>
      <SiteFooter />
    </>
  )
}
