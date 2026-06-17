import React, { useState, useEffect } from 'react';
import {
  Table, Button, Modal, Form, Select, Input, message,
  Space, Tag, Typography, Spin, Row, Col, Popconfirm,
} from 'antd';
import {
  PlusOutlined, FileTextOutlined, StopOutlined, DownloadOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ordersApi, patientsApi, refsApi, orderPdfApi } from '../api/client';

const { Title } = Typography;

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  NEW: { label: 'Новое', color: 'blue' },
  SCHEDULED: { label: 'Запланировано', color: 'green' },
  ARRIVED: { label: 'Прибыл', color: 'cyan' },
  IN_PROGRESS: { label: 'В работе', color: 'orange' },
  ACQUIRED: { label: 'Снимки получены', color: 'purple' },
  TO_REPORT: { label: 'К описанию', color: 'volcano' },
  REPORTING: { label: 'Описывается', color: 'geekblue' },
  SIGNED: { label: 'Подписано', color: 'success' },
  ISSUED: { label: 'Выдано', color: 'default' },
  CANCELLED: { label: 'Отменено', color: 'red' },
};

export const OrdersPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [cancelModal, setCancelModal] = useState<{ open: boolean; orderId: string }>({ open: false, orderId: '' });
  const [patients, setPatients] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [icd10, setIcd10] = useState<any[]>([]);
  const [form] = Form.useForm();
  const [cancelForm] = Form.useForm();

  const patientIdFilter = searchParams.get('patient_id');

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params: any = { limit: 50 };
      if (patientIdFilter) params.patient_id = patientIdFilter;
      const response = await ordersApi.list(params);
      setOrders(response.data || []);
    } catch (error) {
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const fetchRefs = async () => {
    try {
      const [patRes, svcRes, icdRes] = await Promise.all([
        patientsApi.list({ limit: 100 }),
        refsApi.services(),
        refsApi.icd10({ limit: 100 }),
      ]);
      setPatients(patRes.data || []);
      setServices(svcRes.data || []);
      setIcd10(icdRes.data || []);
    } catch (error) {
      console.error('Failed to load references:', error);
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchRefs();
  }, [patientIdFilter]);

  const handleCreate = async (values: any) => {
    try {
      const service = services.find((s: any) => s.id === values.service_id);
      await ordersApi.create({
        ...values,
        modality: service?.modality || 'CT',
      });
      message.success(t('common.success'));
      setModalOpen(false);
      form.resetFields();
      fetchOrders();
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const handleCancel = async () => {
    try {
      const values = await cancelForm.validateFields();
      await ordersApi.updateStatus(cancelModal.orderId, {
        status: 'CANCELLED',
        reason: values.reason,
      });
      message.success(t('orders.cancel') + 'ено');
      setCancelModal({ open: false, orderId: '' });
      cancelForm.resetFields();
      fetchOrders();
    } catch (error: any) {
      if (error.response) {
        message.error(error.response?.data?.detail || t('common.error'));
      }
    }
  };

  const handleDownloadPdf = async (orderId: string) => {
    try {
      const response = await orderPdfApi.pdf(orderId);
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `order-${orderId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      message.error(t('common.error'));
    }
  };

  const columns = [
    {
      title: 'AN',
      dataIndex: 'accession_number',
      key: 'an',
      width: 130,
      render: (v: string) => <code style={{ fontSize: 11, fontWeight: 600 }}>{v}</code>,
    },
    {
      title: t('orders.patient'),
      dataIndex: 'patient_name',
      key: 'patient',
      width: 220,
      render: (v: string, record: any) => (
        <div>
          <span style={{ fontWeight: 500 }}>{v}</span>
          <br />
          <span style={{ fontSize: 11, color: 'var(--c-text2)' }}>{record.modality} · {record.body_part || '—'}</span>
        </div>
      ),
    },
    {
      title: t('orders.diagnosis'),
      dataIndex: 'diagnosis_icd_name',
      key: 'diagnosis',
      ellipsis: true,
      width: 200,
      render: (v: string) => v || '—',
    },
    {
      title: t('orders.priority'),
      dataIndex: 'priority',
      key: 'priority',
      width: 110,
      render: (v: string) => {
        const config: Record<string, { color: string; label: string }> = {
          CITO: { color: 'red', label: 'CITO' },
          URGENT: { color: 'orange', label: 'Срочный' },
          ROUTINE: { color: 'default', label: 'Плановый' },
        };
        return <Tag color={config[v]?.color}>{config[v]?.label}</Tag>;
      },
    },
    {
      title: t('orders.financingType'),
      dataIndex: 'financing_type',
      key: 'financing',
      width: 120,
      render: (v: string) => {
        const labels: Record<string, string> = { GOMBP: 'ГОБМП', OSMS: 'ОСМС', PAID: 'Платно' };
        return <Tag>{labels[v] || v}</Tag>;
      },
    },
    {
      title: t('orders.status'),
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (v: string) => (
        <span className={`status-badge status-${v.toLowerCase()}`}>
          {(STATUS_MAP[v] || { label: v }).label}
        </span>
      ),
    },
    {
      title: '',
      key: 'actions',
      width: 100,
      render: (_: any, record: any) => (
        <Space size="small">
          <Button type="text" size="small" icon={<DownloadOutlined />}
            onClick={() => handleDownloadPdf(record.id)} title={t('orders.print')} />
          {['NEW', 'SCHEDULED'].includes(record.status) && (
            <Popconfirm title={t('orders.cancel') + '?'} onConfirm={() => setCancelModal({ open: true, orderId: record.id })}>
              <Button type="text" size="small" icon={<StopOutlined />} danger title={t('orders.cancel')} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={4} style={{ margin: 0, color: 'var(--c-text)' }}>{t('nav.orders')}</Title>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
            {t('orders.create')}
          </Button>
        </Col>
      </Row>

      <Spin spinning={loading}>
        <Table dataSource={orders} columns={columns} rowKey="id" size="small"
          pagination={{ pageSize: 20 }}
          scroll={{ x: 'max-content' }}
          rowClassName={(record: any) => record.priority === 'CITO' ? 'cito-row' : ''}
          locale={{ emptyText: <div style={{ padding: 60, textAlign: 'center', color: 'var(--c-text2)' }}>
            <FileTextOutlined style={{ fontSize: 40, marginBottom: 12, opacity: 0.3 }} />
            <div style={{ fontSize: 14, fontWeight: 500 }}>{t('orders.noOrders')}</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>{t('orders.noOrdersHint')}</div>
          </div> }} />
      </Spin>

      <Modal title={t('orders.create')} open={modalOpen}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        onOk={() => form.submit()} width={700}>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="patient_id" label={t('orders.patient')} rules={[{ required: true }]}>
                <Select showSearch placeholder="Выберите пациента"
                  options={patients.map((p: any) => ({ value: p.id, label: `${p.full_name} (${p.iin})` }))}
                  filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="service_id" label={t('orders.service')} rules={[{ required: true }]}>
                <Select showSearch placeholder="Выберите услугу"
                  options={services.map((s: any) => ({ value: s.id, label: `${s.name_ru} (${s.modality})` }))}
                  filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="body_part" label={t('orders.bodyPart')}>
                <Input placeholder="Головной мозг, грудная клетка..." />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="diagnosis_icd_id" label={t('orders.diagnosis')}>
                <Select showSearch placeholder="МКБ-10" allowClear
                  options={icd10.map((c: any) => ({ value: c.id, label: `${c.code} — ${c.name_ru}` }))}
                  filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="priority" label={t('orders.priority')} initialValue="ROUTINE">
                <Select options={[
                  { value: 'ROUTINE', label: t('orders.routine') },
                  { value: 'URGENT', label: t('orders.urgent') },
                  { value: 'CITO', label: 'CITO' },
                ]} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="financing_type" label={t('orders.financingType')} initialValue="PAID">
                <Select options={[
                  { value: 'PAID', label: t('orders.paid') },
                  { value: 'GOMBP', label: 'ГОБМП' },
                  { value: 'OSMS', label: 'ОСМС' },
                ]} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="contrast_agent" label="Контраст" initialValue={false}>
                <Select options={[
                  { value: false, label: 'Без контраста' },
                  { value: true, label: 'С контрастом' },
                ]} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="clinical_notes" label={t('orders.clinicalNotes')}>
            <Input.TextArea rows={3} placeholder="Жалобы, анамнез, направление..." />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title={t('orders.cancel')} open={cancelModal.open}
        onCancel={() => { setCancelModal({ open: false, orderId: '' }); cancelForm.resetFields(); }}
        onOk={cancelForm.submit} okButtonProps={{ danger: true }}>
        <Form form={cancelForm} layout="vertical" onFinish={handleCancel}>
          <Form.Item name="reason" label={t('orders.cancelReason')} rules={[{ required: true }]}>
            <Input.TextArea rows={3} placeholder="Укажите причину отмены..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
