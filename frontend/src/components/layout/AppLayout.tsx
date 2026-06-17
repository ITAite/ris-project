import React, { useState, useEffect } from 'react';
import { Layout, Button, Avatar, Dropdown, Badge } from 'antd';
import {
  DashboardOutlined,
  TeamOutlined,
  FileTextOutlined,
  CalendarOutlined,
  ExperimentOutlined,
  MedicineBoxOutlined,
  BookOutlined,
  SettingOutlined,
  MoonOutlined,
  SunOutlined,
  LogoutOutlined,
  UserOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  GlobalOutlined,
  BellOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../stores/authStore';
import { useTheme } from '../../theme/ThemeProvider';
import { notificationsApi } from '../../api/client';
import { useWebSocket } from '../../hooks/useWebSocket';

const { Header, Sider, Content } = Layout;

interface AppLayoutProps {
  children: React.ReactNode;
}

const ROLE_MENU_MAP: Record<string, string[]> = {
  REGISTRAR: ['/dashboard', '/patients', '/orders', '/schedule'],
  TECHNOLOGIST: ['/dashboard', '/worklist'],
  RADIOLOGIST: ['/dashboard', '/reports', '/worklist'],
  HEAD: ['/dashboard', '/reports', '/worklist', '/admin', '/references'],
  REFERRER: ['/dashboard', '/patients', '/orders', '/reports'],
  ADMIN: ['/dashboard', '/patients', '/orders', '/schedule', '/worklist', '/reports', '/references', '/admin'],
};

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, user } = useAuthStore();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const [citoCount, setCitoCount] = useState(0);

  const currentLang = i18n.language;

  const fetchCitoCount = async () => {
    try {
      const res = await notificationsApi.cito();
      setCitoCount((res.data || []).length);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    fetchCitoCount();
  }, []);

  useWebSocket('cito', (msg) => {
    if (msg.type === 'cito_notification') {
      fetchCitoCount();
    }
  });

  const allMenuItems = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: t('nav.dashboard') },
    { key: '/patients', icon: <TeamOutlined />, label: t('nav.patients') },
    { key: '/orders', icon: <FileTextOutlined />, label: t('nav.orders') },
    { key: '/schedule', icon: <CalendarOutlined />, label: t('nav.schedule') },
    { key: '/worklist', icon: <ExperimentOutlined />, label: t('nav.worklist') },
    { key: '/reports', icon: <MedicineBoxOutlined />, label: t('nav.reports'), badge: citoCount },
    { key: '/references', icon: <BookOutlined />, label: t('nav.references') },
    { key: '/admin', icon: <SettingOutlined />, label: t('nav.admin') },
  ];

  const allowedRoutes = (user?.role && ROLE_MENU_MAP[user.role]) || ROLE_MENU_MAP.ADMIN;
  const menuItems = allMenuItems.filter(item => allowedRoutes.includes(item.key));

  const handleMenuClick = (key: string) => {
    navigate(key);
  };

  const toggleLanguage = () => {
    const newLang = currentLang === 'ru' ? 'kz' : 'ru';
    i18n.changeLanguage(newLang);
    localStorage.setItem('ris-lang', newLang);
  };

  const userMenuItems = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: `${user?.last_name || ''} ${user?.first_name || ''}`,
      disabled: true,
    },
    { type: 'divider' as const },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: t('auth.logout'),
      danger: true,
      onClick: logout,
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={220}
        style={{
          background: 'var(--c-sidebar)',
          boxShadow: '2px 0 8px rgba(0,0,0,0.15)',
        }}
      >
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: collapsed ? 0 : '0 16px',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          {!collapsed && (
            <div>
              <div style={{ color: '#fff', fontSize: 16, fontWeight: 700, letterSpacing: 0.5 }}>
                RIS MVP
              </div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 2 }}>
                {t('app.subtitle')}
              </div>
            </div>
          )}
          {collapsed && (
            <div style={{ color: '#fff', fontSize: 18, fontWeight: 700 }}>R</div>
          )}
        </div>

        <div style={{ padding: '8px 0' }}>
          {menuItems.map((item) => (
            <div
              key={item.key}
              onClick={() => handleMenuClick(item.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: collapsed ? '12px 0' : '10px 16px',
                margin: '2px 8px',
                borderRadius: 6,
                cursor: 'pointer',
                color: location.pathname === item.key ? '#fff' : 'rgba(255,255,255,0.6)',
                background: location.pathname === item.key ? 'var(--c-accent)' : 'transparent',
                transition: 'all 0.2s ease',
                justifyContent: collapsed ? 'center' : 'flex-start',
                fontSize: 13,
                fontWeight: location.pathname === item.key ? 600 : 400,
              }}
              onMouseEnter={(e) => {
                if (location.pathname !== item.key) {
                  e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
                  e.currentTarget.style.color = '#fff';
                }
              }}
              onMouseLeave={(e) => {
                if (location.pathname !== item.key) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = 'rgba(255,255,255,0.6)';
                }
              }}
            >
              <span style={{ fontSize: 16, display: 'flex', alignItems: 'center' }}>
                {item.icon}
              </span>
              {!collapsed && <span>{item.label}</span>}
              {item.badge ? <Badge count={item.badge} size="small" style={{ marginLeft: 6 }} /> : null}
            </div>
          ))}
        </div>
      </Sider>

      <Layout>
        <Header
          style={{
            background: 'var(--c-surface)',
            borderBottom: '1px solid var(--c-border)',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 56,
            position: 'sticky',
            top: 0,
            zIndex: 100,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
              style={{ color: 'var(--c-text)' }}
            />
            <span style={{ color: 'var(--c-text2)', fontSize: 12 }}>
              {new Date().toLocaleDateString(currentLang === 'kz' ? 'kk-KZ' : 'ru-RU', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Badge count={citoCount} size="small">
              <Button
                type="text"
                icon={<BellOutlined />}
                onClick={() => navigate('/reports')}
                style={{ color: 'var(--c-text)' }}
              />
            </Badge>
            <Button
              type="text"
              icon={<GlobalOutlined />}
              onClick={toggleLanguage}
              style={{ color: 'var(--c-text)', fontSize: 12 }}
            >
              {currentLang === 'ru' ? 'ҚАЗ' : 'РУС'}
            </Button>
            <Button
              type="text"
              icon={theme === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
              style={{ color: 'var(--c-text)' }}
            />
            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <Avatar
                  size="small"
                  style={{
                    background: 'var(--c-accent)',
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {user?.first_name?.[0]}{user?.last_name?.[0]}
                </Avatar>
                <span style={{ color: 'var(--c-text)', fontSize: 13, fontWeight: 500 }}>
                  {user?.last_name} {user?.first_name?.[0]}.
                </span>
              </div>
            </Dropdown>
          </div>
        </Header>

        <Content
          style={{
            margin: 16,
            padding: 20,
            background: 'var(--c-surface)',
            borderRadius: 8,
            border: '1px solid var(--c-border)',
            minHeight: 280,
            overflow: 'auto',
          }}
        >
          {children}
        </Content>
      </Layout>
    </Layout>
  );
};
