import React, { useState, useEffect } from 'react';
import {
  Card, Table, Input, Button, Modal, Form, Select, DatePicker,
  message, Space, Tag, Typography, Row, Col, Spin, Drawer, Descriptions, List,
} from 'antd';
import {
  SearchOutlined, PlusOutlined, UserOutlined,
  FileTextOutlined, HistoryOutlined, EditOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { patientsApi } from '../api/client';
import { handleApiError } from '../api/errorHandler';

const { Title, Text } = Typography;

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  NEW: { label: 'Новое', color: 'blue' },
  SCHEDULED: { label: 'Запланировано', color: 'green' },
  ARRIVED: { label: 'Прибыл', color: 'cyan' },
  IN_PROGRESS: { label: 'В работе', color: 'orange' },
  ACQUIRED: { label: 'Снимки', color: 'purple' },
  TO_REPORT: { label: 'К описанию', color: 'volcano' },
  REPORTING: { label: 'Описывается', color: 'geekblue' },
  SIGNED: { label: 'Подписано', color: 'success' },
  ISSUED: { label: 'Выдано', color: 'default' },
  CANCELLED: { label: 'Отменено', color: 'red' },
};

export const PatientsPage: React.FC = () => {
  const { t } = useTranslation();
  const [patients, setPatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editModal, setEditModal] = useState<{ open: boolean; patient: any }>({ open: false, patient: null });
  const [historyDrawer, setHistoryDrawer] = useState<{ open: boolean; patientId: string; data: any }>({
    open: false, patientId: '', data: null,
  });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();
  const navigate = useNavigate();

  const fetchPatients = async () => {
    setLoading(true);
    try {
      const response = await patientsApi.list({ search: search || undefined, limit: 50 });
      setPatients(response.data || []);
    } catch (error) {
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, [search]);

  const handleCreate = async (values: any) => {
    try {
      await patientsApi.create({
        ...values,
        birth_date: values.birth_date.format('YYYY-MM-DD'),
      });
      message.success(t('common.success'));
      setModalOpen(false);
      form.resetFields();
      fetchPatients();
    } catch (error: any) {
      handleApiError(error, form);
    }
  };

  const handleEdit = async (values: any) => {
    try {
      await patientsApi.update(editModal.patient.id, {
        ...values,
        birth_date: values.birth_date?.format('YYYY-MM-DD'),
      });
      message.success(t('common.success'));
      setEditModal({ open: false, patient: null });
      editForm.resetFields();
      fetchPatients();
    } catch (error: any) {
      handleApiError(error, editForm);
    }
  };

  const openHistory = async (patientId: string) => {
    setHistoryDrawer({ open: true, patientId, data: null });
    setHistoryLoading(true);
    try {
      const response = await patientsApi.history(patientId);
      setHistoryDrawer({ open: true, patientId, data: response.data });
    } catch (error) {
      message.error(t('common.error'));
    } finally {
      setHistoryLoading(false);
    }
  };

  const openEdit = (patient: any) => {
    editForm.setFieldsValue({
      ...patient,
      birth_date: patient.birth_date ? dayjs(patient.birth_date) : null,
    });
    setEditModal({ open: true, patient });
  };

  const columns = [
    {
      title: t('patients.iin'),
      dataIndex: 'iin',
      key: 'iin',
      width: 120,
      render: (v: string) => <code style={{ fontSize: 11 }}>{v}</code>,
    },
    {
      title: t('patients.lastName'),
      dataIndex: 'full_name',
      key: 'name',
      render: (v: string) => (
        <Space><UserOutlined style={{ color: 'var(--c-accent)' }} /><span style={{ fontWeight: 500 }}>{v}</span></Space>
      ),
    },
    {
      title: t('patients.birthDate'),
      dataIndex: 'birth_date',
      key: 'birth_date',
      width: 120,
      render: (v: string) => v ? dayjs(v).format('DD.MM.YYYY') : '-',
    },
    {
      title: t('patients.phone'),
      dataIndex: 'phone',
      key: 'phone',
      width: 140,
    },
    {
      title: t('patients.benefitCategory'),
      dataIndex: 'benefit_category',
      key: 'benefit',
      width: 100,
      render: (v: string) => {
        const colors: Record<string, string> = { GOMBP: 'blue', OSMS: 'green', DISABLED: 'orange', NONE: 'default' };
        const labels: Record<string, string> = { GOMBP: 'ГОБМП', OSMS: 'ОСМС', DISABLED: 'Инвалид', NONE: '-' };
        return v !== 'NONE' ? <Tag color={colors[v]}>{labels[v]}</Tag> : '-';
      },
    },
    {
      title: '',
      key: 'actions',
      width: 160,
      render: (_: any, record: any) => (
        <Space size="small">
          <Button type="text" size="small" icon={<EditOutlined />}
            onClick={() => openEdit(record)} title={t('common.edit')} />
          <Button type="text" size="small" icon={<HistoryOutlined />}
            onClick={() => openHistory(record.id)} title={t('patients.history')} />
          <Button type="text" size="small" icon={<FileTextOutlined />}
            onClick={() => navigate(`/orders?patient_id=${record.id}`)} title={t('nav.orders')} />
        </Space>
      ),
    },
  ];

  const patientFormFields = (
    <>
      <Row gutter={16}>
        <Col span={12}>
          <Form.Item
            name="iin"
            label={t('patients.iin')}
            tooltip="ИИН РК: 12 цифр. Первые 6 — дата рождения в формате DDMMYY (например, 150388 для 15.03.1988)."
            rules={[
              { required: true, len: 12, message: 'ИИН должен содержать ровно 12 цифр' },
              { pattern: /^\d{12}$/, message: 'ИИН должен содержать только цифры' },
            ]}
          >
            <Input
              maxLength={12}
              placeholder="150388400215"
              onChange={(e) => {
                // Авто-форматирование: оставляем только цифры
                const onlyDigits = e.target.value.replace(/\D/g, '').slice(0, 12);
                if (onlyDigits !== e.target.value) {
                  e.target.value = onlyDigits;
                }
                // Авто-заполнение даты рождения из ИИН
                if (onlyDigits.length === 12) {
                  const day = onlyDigits.slice(0, 2);
                  const month = onlyDigits.slice(2, 4);
                  const yearPrefix = onlyDigits.slice(4, 6);
                  const century = onlyDigits[6];
                  let year: number | null = null;
                  if (century === '1' || century === '2') year = 1800 + parseInt(yearPrefix);
                  else if (century === '3' || century === '4') year = 1900 + parseInt(yearPrefix);
                  else if (century === '5' || century === '6') year = 2000 + parseInt(yearPrefix);
                  if (year) {
                    const d = parseInt(day), m = parseInt(month);
                    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
                      const dateStr = `${day}.${month}.${year}`;
                      // setFieldsValue сработает только если DatePicker зарегистрирован
                      form.setFieldValue('birth_date', dayjs(dateStr, 'DD.MM.YYYY'));
                    }
                  }
                }
              }}
            />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="birth_date" label={t('patients.birthDate')} rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} format="DD.MM.YYYY" />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col span={8}>
          <Form.Item name="last_name" label={t('patients.lastName')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item name="first_name" label={t('patients.firstName')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item name="middle_name" label={t('patients.middleName')}>
            <Input />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col span={8}>
          <Form.Item name="gender" label={t('patients.gender')} rules={[{ required: true }]}>
            <Select options={[{ value: 'M', label: t('patients.male') }, { value: 'F', label: t('patients.female') }]} />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item
            name="phone"
            label={t('patients.phone')}
            rules={[
              {
                validator: (_, value) => {
                  if (!value) return Promise.resolve();
                  const digits = value.replace(/\D/g, '');
                  const normalized = digits.length === 10 ? '7' + digits : digits;
                  if (/^7\d{10}$/.test(normalized)) return Promise.resolve();
                  return Promise.reject(new Error(t('patients.phoneInvalid')));
                },
              },
            ]}
          >
            <Input placeholder="+7 (701) 234-56-78" />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item name="benefit_category" label={t('patients.benefitCategory')} initialValue="NONE">
            <Select options={[
              { value: 'NONE', label: t('patients.none') },
              { value: 'GOMBP', label: t('patients.gombp') },
              { value: 'OSMS', label: t('patients.osms') },
            ]} />
          </Form.Item>
        </Col>
      </Row>
      <Form.Item name="notes" label="Примечания">
        <Input.TextArea rows={2} />
      </Form.Item>
    </>
  );

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col><Title level={4} style={{ margin: 0, color: 'var(--c-text)' }}>{t('nav.patients')}</Title></Col>
        <Col><Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>{t('patients.create')}</Button></Col>
      </Row>

      <Card style={{ marginBottom: 16 }} bodyStyle={{ padding: 12 }}>
        <Input placeholder={t('patients.search')} prefix={<SearchOutlined />}
          value={search} onChange={(e) => setSearch(e.target.value)} allowClear style={{ maxWidth: 400 }} />
      </Card>

      <Spin spinning={loading}>
        <Table dataSource={patients} columns={columns} rowKey="id" size="small" pagination={{ pageSize: 20 }} />
      </Spin>

      <Modal title={t('patients.create')} open={modalOpen}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        onOk={() => form.submit()} width={600}>
        <Form form={form} layout="vertical" onFinish={handleCreate}>{patientFormFields}</Form>
      </Modal>

      <Modal title={t('common.edit')} open={editModal.open}
        onCancel={() => { setEditModal({ open: false, patient: null }); editForm.resetFields(); }}
        onOk={() => editForm.submit()} width={600}>
        <Form form={editForm} layout="vertical" onFinish={handleEdit}>{patientFormFields}</Form>
      </Modal>

      <Drawer title={t('patients.history')} open={historyDrawer.open} width={500}
        onClose={() => setHistoryDrawer({ open: false, patientId: '', data: null })}>
        <Spin spinning={historyLoading}>
          {historyDrawer.data ? (
            <>
              <Descriptions bordered size="small" column={1} style={{ marginBottom: 16 }}>
                <Descriptions.Item label={t('patients.lastName')}>{historyDrawer.data.patient_name}</Descriptions.Item>
                <Descriptions.Item label="Всего">{historyDrawer.data.total} исследований</Descriptions.Item>
              </Descriptions>
              <List
                dataSource={historyDrawer.data.orders || []}
                renderItem={(order: any) => (
                  <List.Item>
                    <Space direction="vertical" size={0} style={{ width: '100%' }}>
                      <Space>
                        <code style={{ fontSize: 11 }}>{order.accession_number}</code>
                        <Tag>{order.modality}</Tag>
                        <span className={`status-badge status-${order.status?.toLowerCase()}`}>
                          {STATUS_MAP[order.status]?.label || order.status}
                        </span>
                      </Space>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {order.service_name} · {order.body_part || '—'} · {order.created_at ? dayjs(order.created_at).format('DD.MM.YYYY HH:mm') : ''}
                      </Text>
                    </Space>
                  </List.Item>
                )}
              />
            </>
          ) : (
            <Text type="secondary">{t('common.noData')}</Text>
          )}
        </Spin>
      </Drawer>
    </div>
  );
};
