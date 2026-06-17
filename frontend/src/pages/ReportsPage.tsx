import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Button, Col, message, Row, Space, Spin, Table, Tag, Tooltip, Typography,
} from 'antd';
import {
  CheckCircleOutlined, EditOutlined, FileTextOutlined, InfoCircleOutlined,
  MedicineBoxOutlined, PlusOutlined, ReloadOutlined, SendOutlined, WarningOutlined, EyeOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { reportsApi } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const { Title, Text } = Typography;

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Черновик', color: 'default' },
  SIGNED: { label: 'Подписано', color: 'success' },
  ISSUED: { label: 'Выдано', color: 'blue' },
};

export const ReportsPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';

  const fetchReports = async () => {
    setLoading(true);
    try {
      const response = await reportsApi.list();
      setReports(response.data || []);
    } catch {
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  useEffect(() => {
    const orderId = searchParams.get('order_id');
    if (orderId) {
      setSearchParams({}, { replace: true });
      if (!isAdmin) {
        navigate(`/reports/new?order_id=${orderId}`, { replace: true });
      }
    }
  }, [searchParams, navigate, setSearchParams, isAdmin]);

  const handleSign = async (reportId: string) => {
    try {
      await reportsApi.sign(reportId);
      message.success(t('reports.signed'));
      fetchReports();
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const handleIssue = async (reportId: string) => {
    try {
      await reportsApi.issue(reportId);
      message.success(t('reports.issued'));
      fetchReports();
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const handleNewVersion = async (reportId: string) => {
    try {
      const res = await reportsApi.newVersion(reportId);
      message.success('Новая версия создана');
      navigate(`/reports/${res.data.id}/edit`);
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const handleSecondOpinion = async (reportId: string) => {
    try {
      const original = reports.find(r => r.id === reportId);
      const res = await reportsApi.secondOpinion(reportId, {
        order_id: original?.order_id,
        protocol_template_id: original?.protocol_template_id,
        structured_fields: original?.structured_fields,
        description_text: original?.description_text,
        conclusion_text: original?.conclusion_text,
        critical_finding: original?.critical_finding,
        diagnosis_icd_codes: original?.diagnosis_icd_codes,
      });
      message.success(t('reports.secondOpinion') + ' создано');
      navigate(`/reports/${res.data.id}/edit`);
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const columns = [
    {
      title: t('orders.patient'),
      key: 'patient',
      render: (_: any, record: any) => (
        <div>
          <span style={{ fontWeight: 600 }}>{record.patient_name || '—'}</span>
          <br />
          <code>AN: {record.accession_number || '—'}</code>
        </div>
      ),
    },
    {
      title: t('admin.radiologist'),
      dataIndex: 'radiologist_name',
      key: 'doctor',
      width: 170,
    },
    {
      title: t('reports.conclusion'),
      key: 'text',
      ellipsis: true,
      render: (_: any, record: any) => (
        <div>
          <Text ellipsis style={{ maxWidth: 280 }}>
            {record.conclusion_text || '—'}
          </Text>
          {record.critical_finding && (
            <Tag color="red" icon={<WarningOutlined />} style={{ marginLeft: 8, fontSize: 10 }}>
              {t('reports.criticalFinding')}
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: t('reports.version'),
      dataIndex: 'version',
      key: 'version',
      width: 80,
      align: 'center' as const,
      render: (v: string) => <code>v{v}</code>,
    },
    {
      title: t('common.filter'),
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (v: string) => (
        <Tag color={(STATUS_MAP[v] || { color: 'default' }).color}>
          {(STATUS_MAP[v] || { label: v }).label}
        </Tag>
      ),
    },
    {
      title: t('common.edit'),
      key: 'actions',
      width: 300,
      render: (_: any, record: any) => (
        <Space size="small" wrap>
          {isAdmin ? (
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => navigate(`/reports/${record.id}/edit`)}
            >
              Просмотр
            </Button>
          ) : (
            <>
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => navigate(`/reports/${record.id}/edit`)}
              >
                {record.status === 'DRAFT' ? t('common.edit') : 'Открыть'}
              </Button>
              {record.status === 'DRAFT' && (
                <Button size="small" type="primary" icon={<CheckCircleOutlined />} onClick={() => handleSign(record.id)}>
                  {t('reports.sign')}
                </Button>
              )}
              {(record.status === 'SIGNED' || record.status === 'ISSUED') && user?.id === record.radiologist_id && (
                <Button size="small" icon={<EditOutlined />} onClick={() => handleNewVersion(record.id)}>
                  Новая версия
                </Button>
              )}
              {record.status === 'SIGNED' && (
                <Button size="small" type="primary" icon={<SendOutlined />} onClick={() => handleIssue(record.id)}>
                  {t('reports.issue')}
                </Button>
              )}
              {record.status === 'ISSUED' && (
                <Button size="small" icon={<InfoCircleOutlined />} onClick={() => handleSecondOpinion(record.id)}>
                  {t('reports.secondOpinion')}
                </Button>
              )}
            </>
          )}
          <Tooltip title="Скачать PDF">
            <Button size="small" icon={<FileTextOutlined />} href={`/api/reports/${record.id}/pdf`} target="_blank" />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={4} style={{ margin: 0, color: 'var(--c-text)' }}>
            <MedicineBoxOutlined style={{ marginRight: 8 }} />
            {t('reports.title')}
          </Title>
        </Col>
        <Col>
          <Space>
            {!isAdmin && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/reports/new')}>
                {t('reports.create')}
              </Button>
            )}
            <Button icon={<ReloadOutlined />} onClick={fetchReports} loading={loading}>
              {t('common.refresh')}
            </Button>
          </Space>
        </Col>
      </Row>

      <Alert
        message="Рабочий журнал заключений"
        description="Черновики открываются в полноэкранном редакторе с шаблонами, DICOM-вьюером и горячими клавишами."
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Spin spinning={loading}>
        <Table
          dataSource={reports}
          columns={columns}
          rowKey="id"
          size="small"
          pagination={{ pageSize: 20 }}
        />
      </Spin>
    </div>
  );
};
