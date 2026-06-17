import React, { useState } from 'react';
import { Card, Form, Input, Button, message, Typography, Space, Alert } from 'antd';
import {
  MedicineBoxOutlined,
  LoginOutlined,
  MoonOutlined,
  SunOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useTheme } from '../theme/ThemeProvider';
import { authApi } from '../api/client';

const { Title, Text } = Typography;

export const LoginPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();

  const onFinish = async (values: { login: string; password: string }) => {
    setLoading(true);
    setError('');
    try {
      const response = await authApi.login(values.login, values.password);
      const { access_token, user } = response.data;
      login(access_token, user);
      message.success(t('auth.login') + ' выполнен');
      navigate('/');
    } catch (err: any) {
      // Подробная обработка ошибок для страницы входа.
      // Важно: не используем интерцептор 401 (он отключён для /auth/login в client.ts),
      // поэтому сюда попадает реальный ответ сервера.
      const status = err.response?.status;
      const detail = err.response?.data?.detail;

      if (status === 401) {
        // 401 от /auth/login = "Неверный логин или пароль"
        setError(detail || t('auth.loginError'));
      } else if (status === 403) {
        setError(t('auth.loginBlocked'));
      } else if (status === 422) {
        // Pydantic validation error — детали в массиве detail
        if (Array.isArray(detail)) {
          setError(detail.map((e: any) => e.msg).join('; '));
        } else {
          setError(detail || 'Ошибка валидации данных');
        }
      } else if (status >= 500) {
        setError('Ошибка сервера. Попробуйте позже или обратитесь к администратору.');
      } else if (!err.response) {
        // Сетевая ошибка — нет ответа от сервера вообще
        setError(t('auth.networkError'));
      } else {
        setError(detail || t('common.error'));
      }
    } finally {
      setLoading(false);
    }
  };

  // Тема-зависимый фон страницы входа
  const pageBackground =
    theme === 'dark'
      ? 'linear-gradient(135deg, #0d1117 0%, #161b22 100%)'
      : 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: pageBackground,
        position: 'relative',
        transition: 'background 0.35s ease',
      }}
    >
      {/* Переключатель темы в правом верхнем углу */}
      <Button
        type="text"
        icon={theme === 'dark' ? <SunOutlined /> : <MoonOutlined />}
        onClick={toggleTheme}
        style={{
          position: 'absolute',
          top: 20,
          right: 20,
          color: '#fff',
          background: 'rgba(255,255,255,0.1)',
          border: '1px solid rgba(255,255,255,0.2)',
          borderRadius: 8,
          width: 40,
          height: 40,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
      />

      <Card
        style={{
          width: 420,
          borderRadius: 12,
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          border: 'none',
          background: 'var(--c-surface)',
        }}
        styles={{ body: { padding: '40px 32px' } }}
      >
        <Space direction="vertical" align="center" style={{ width: '100%', marginBottom: 32 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 32,
              color: '#fff',
            }}
          >
            <MedicineBoxOutlined />
          </div>
          <Title level={3} style={{ margin: 0, color: 'var(--c-text)' }}>
            RIS MVP
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {t('app.subtitle')}
          </Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            Республика Казахстан
          </Text>
        </Space>

        {error && (
          <Alert
            message={error}
            type="error"
            showIcon
            closable
            onClose={() => setError('')}
            style={{ marginBottom: 16 }}
          />
        )}

        <Form
          name="login"
          onFinish={onFinish}
          layout="vertical"
          size="large"
          autoComplete="off"
        >
          <Form.Item
            name="login"
            rules={[{ required: true, message: t('auth.username') + ' обязателен' }]}
          >
            <Input
              placeholder={t('auth.username')}
              prefix={<span style={{ color: 'var(--c-text2)' }}>@</span>}
              style={{ background: 'var(--c-surface2)' }}
              autoComplete="username"
            />
          </Form.Item>
          <Form.Item
            name="password"
            rules={[{ required: true, message: t('auth.password') + ' обязателен' }]}
          >
            <Input.Password
              placeholder={t('auth.password')}
              style={{ background: 'var(--c-surface2)' }}
              autoComplete="current-password"
            />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, marginTop: 24 }}>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              icon={<LoginOutlined />}
              style={{ height: 44, fontSize: 15, fontWeight: 600 }}
            >
              {t('auth.loginButton')}
            </Button>
          </Form.Item>
        </Form>

        <div style={{ marginTop: 24, textAlign: 'center' }}>
          <Text type="secondary" style={{ fontSize: 11 }}>
            Демо: admin / test123
          </Text>
        </div>
      </Card>
    </div>
  );
};
