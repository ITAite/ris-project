import React, { useState, useEffect } from 'react';
import {
  Card, Table, Input, Button, Modal, Form, Select,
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
  const [iinDateWarning, setIinDateWarning] = useState('');
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();
  const navigate = useNavigate();

  const validateIinDate = (iin: string, birthDate: dayjs.Dayjs | null) => {
    if (!iin || iin.length < 6 || !birthDate) {
      setIinDateWarning('');
      return;
    }
    const iinDate = `${iin.substring(4, 6)}.${iin.substring(2, 4)}.${iin.substring(0, 2)}`;
    const bd = birthDate.format('DD.MM.YY');
    if (iinDate !== bd) {
      setIinDateWarning(`Дата рождения (${birthDate.format('DD.MM.YYYY')}) не соответствует ИИН (${iinDate})`);
    } else {
      setIinDateWarning('');
    }
  };

  const formatPhone = (v: string) => {
    const digits = (v || '').replace(/\D/g, '');
    if (digits.length === 0) return '';
    let res = '+7';
    if (digits.length > 1) res += ' (' + digits.substring(1, Math.min(4, digits.length));
    if (digits.length > 4) res += ') ' + digits.substring(4, Math.min(7, digits.length));
    if (digits.length > 7) res += '-' + digits.substring(7, Math.min(9, digits.length));
    if (digits.length > 9) res += '-' + digits.substring(9, Math.min(11, digits.length));
    return res;
  };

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
      if (!values.birth_date || values.birth_date.length < 10) {
        message.warning('Введите дату рождения');
        return;
      }
      const bd = dayjs(values.birth_date, 'DD.MM.YYYY');
      if (!bd.isValid()) {
        message.warning('Некорректная дата рождения');
        return;
      }
      await patientsApi.create({
        ...values,
        birth_date: bd.format('YYYY-MM-DD'),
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
      let bdStr: string | undefined;
      if (values.birth_date && values.birth_date.length === 10) {
        const d = dayjs(values.birth_date, 'DD.MM.YYYY');
        if (d.isValid()) bdStr = d.format('YYYY-MM-DD');
      }
      await patientsApi.update(editModal.patient.id, {
        ...values,
        birth_date: bdStr,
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

  const openEdit = async (patient: any) => {
    try {
      const response = await patientsApi.get(patient.id);
      const full = response.data;
      const bdStr = full.birth_date ? dayjs(full.birth_date).format('DD.MM.YYYY') : '';
      editForm.setFieldsValue({
        ...full,
        birth_date: bdStr,
      });
      validateIinDate(full.iin, bdStr ? dayjs(bdStr, 'DD.MM.YYYY') : null);
      setEditModal({ open: true, patient: full });
    } catch (error) {
      message.error(t('common.error'));
    }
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
          <Form.Item name="iin" label={t('patients.iin')} rules={[{ required: true, len: 12, message: '12 цифр' }]}>
            <Input maxLength={12} placeholder="880312400215" onChange={(e) => {
              const iin = e.target.value;
              const bdStr = form.getFieldValue('birth_date') || editForm.getFieldValue('birth_date');
              validateIinDate(iin, bdStr ? dayjs(bdStr, 'DD.MM.YYYY') : null);
            }} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="birth_date" label={t('patients.birthDate')} validateTrigger="onSubmit"
            rules={[
              { required: true, message: 'Введите дату рождения' },
              { pattern: /^\d{2}\.\d{2}\.\d{4}$/, message: 'Формат: ДД.ММ.ГГГГ' },
            ]}
            getValueFromEvent={(e) => {
              let val = e.target.value.replace(/[^\d]/g, '');
              if (val.length > 2) val = val.substring(0, 2) + '.' + val.substring(2);
              if (val.length > 5) val = val.substring(0, 5) + '.' + val.substring(5);
              if (val.length > 10) val = val.substring(0, 10);
              if (val.length === 10) {
                const d = dayjs(val, 'DD.MM.YYYY');
                if (d && d.isValid()) {
                  const iin = form.getFieldValue('iin') || editForm.getFieldValue('iin');
                  validateIinDate(iin, d);
                } else {
                  const iin = form.getFieldValue('iin') || editForm.getFieldValue('iin');
                  validateIinDate(iin, null);
                }
              } else {
                const iin = form.getFieldValue('iin') || editForm.getFieldValue('iin');
                validateIinDate(iin, null);
              }
              return val;
            }}
            getValueProps={(v) => ({ value: v || '' })}>
            <Input maxLength={10} placeholder="ДД.ММ.ГГГГ" />
          </Form.Item>
        </Col>
      </Row>
      {iinDateWarning && (
        <Row style={{ marginBottom: 16 }}>
          <Col span={24}>
            <Typography.Text type="warning">{iinDateWarning}</Typography.Text>
          </Col>
        </Row>
      )}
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
          <Form.Item name="phone" label={t('patients.phone')}
            getValueFromEvent={(e) => e.target.value.replace(/\D/g, '')}
            getValueProps={(v) => ({ value: formatPhone(v) })}>
            <Input placeholder="+7 (7XX) XXX-XX-XX" />
          </Form.Item>
        </Col>
        <Col span={8}>
          <Form.Item name="benefit_category" label={t('patients.benefitCategory')}>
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
        <Col><Button type="primary" icon={<PlusOutlined />} onClick={() => { setModalOpen(true); setIinDateWarning(''); form.resetFields(); }}>{t('patients.create')}</Button></Col>
      </Row>

      <Card style={{ marginBottom: 16 }} bodyStyle={{ padding: 12 }}>
        <Input placeholder={t('patients.search')} prefix={<SearchOutlined />}
          value={search} onChange={(e) => setSearch(e.target.value)} allowClear style={{ maxWidth: 400 }} />
      </Card>

      <Spin spinning={loading}>
        <Table dataSource={patients} columns={columns} rowKey="id" size="small" pagination={{ pageSize: 20 }} />
      </Spin>

      <Modal title={t('patients.create')} open={modalOpen}
        onCancel={() => { setModalOpen(false); form.resetFields(); setIinDateWarning(''); }}
        onOk={() => form.submit()} width={600}>
        <Form form={form} layout="vertical" onFinish={handleCreate} initialValues={{ benefit_category: 'NONE' }}>{patientFormFields}</Form>
      </Modal>

      <Modal title={t('common.edit')} open={editModal.open}
        onCancel={() => { setEditModal({ open: false, patient: null }); editForm.resetFields(); setIinDateWarning(''); }}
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
