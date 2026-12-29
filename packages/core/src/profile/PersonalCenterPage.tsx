import { useState } from 'react'
import { PagePanel } from '@dovetail-dev/ui'
import { useDovetail } from '../shell'
import { MfaCard } from './MfaCard'
import { OAuthGrantsCard } from './OAuthGrantsCard'
import { PasswordCard } from './PasswordCard'
import { ProfileBasicsCard } from './ProfileBasicsCard'
import { SessionsCard } from './SessionsCard'
import { SocialBindingsCard } from './SocialBindingsCard'
import './profile.css'

type SectionKey = 'profile' | 'password' | 'sessions' | 'mfa' | 'social' | 'grants'

interface ProfileSection {
  key: SectionKey
  label: string
  caption: string
}

const SECTIONS: ProfileSection[] = [
  { key: 'profile', label: '基本资料', caption: '姓名、手机与邮箱' },
  { key: 'password', label: '修改密码', caption: '登录密码维护' },
  { key: 'sessions', label: '已登录客户端', caption: '在线会话与强制下线' },
  { key: 'mfa', label: '二次验证', caption: 'TOTP 动态口令' },
  { key: 'social', label: '三方绑定', caption: '社交账号绑定与解绑' },
  { key: 'grants', label: '已授权应用', caption: 'OAuth 记忆授权与撤销' },
]

/** 个人中心：头像下拉静态入口，无需菜单权限，所有登录用户均可访问。 */
export function PersonalCenterPage() {
  const { auth } = useDovetail()
  const [active, setActive] = useState<SectionKey>('profile')
  const info = auth.userInfo
  const current = SECTIONS.find((s) => s.key === active)

  return (
    <PagePanel
      aside={
        <nav className="dt-profile-nav" aria-label="个人中心导航">
          <div className="dt-profile-nav-title">个人中心</div>
          {SECTIONS.map((section) => (
            <button
              key={section.key}
              type="button"
              className={`dt-profile-nav-item${active === section.key ? ' active' : ''}`}
              onClick={() => setActive(section.key)}
            >
              <span className="dt-profile-nav-label">{section.label}</span>
              <span className="dt-profile-nav-caption">{section.caption}</span>
            </button>
          ))}
        </nav>
      }
      asideWidth={216}
    >
      <div className="dt-profile-main">
        <div className="dt-profile-head">
          <div>
            <div className="dt-profile-eyebrow">PERSONAL CENTER</div>
            <h2>{current?.label || '个人中心'}</h2>
          </div>
          <div className="dt-profile-identity">
            <span className="dt-profile-mono">{info?.username || '—'}</span>
            {info?.tenantName && <span className="dt-profile-tenant">{info.tenantName}</span>}
          </div>
        </div>
        {active === 'profile' && <ProfileBasicsCard />}
        {active === 'password' && <PasswordCard />}
        {active === 'sessions' && <SessionsCard />}
        {active === 'mfa' && <MfaCard />}
        {active === 'social' && <SocialBindingsCard />}
        {active === 'grants' && <OAuthGrantsCard />}
      </div>
    </PagePanel>
  )
}

export default PersonalCenterPage
