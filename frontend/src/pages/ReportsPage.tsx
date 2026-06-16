import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Table, Button, Modal, Form, Input, Select, Tag, message,
  Typography, Spin, Space, Row, Col, Divider, Alert, Tooltip, Checkbox, InputNumber, Descriptions,
} from 'antd';
import {
  MedicineBoxOutlined, FileTextOutlined, CheckCircleOutlined,
  SendOutlined, EditOutlined, ReloadOutlined, PlusOutlined,
  WarningOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { reportsApi, refsApi, ordersApi, dicomApi } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const { Title, Text } = Typography;
const { TextArea } = Input;

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  DRAFT: { label: 'Черновик', color: 'default' },
  SIGNED: { label: 'Подписано', color: 'success' },
  ISSUED: { label: 'Выдано', color: 'blue' },
};

export const ReportsPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reports, setReports] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editModal, setEditModal] = useState<{ open: boolean; report: any }>({ open: false, report: null });
  const [orderInfo, setOrderInfo] = useState<any>(null);
  const [viewerState, setViewerState] = useState<{ url: string | null; loading: boolean; error: string | null }>({ url: null, loading: false, error: null });
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [icd10, setIcd10] = useState<any[]>([]);
  const [form] = Form.useForm();
  const { user } = useAuthStore();

  const fetchReports = async () => {
    setLoading(true);
    try {
      const response = await reportsApi.list();
      setReports(response.data || []);
    } catch (error) {
      message.error(t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const fetchTemplates = async (serviceId?: string) => {
    try {
      const params: any = {};
      if (serviceId) params.service_id = serviceId;
      const response = await refsApi.protocolTemplates(params);
      setTemplates(response.data || []);
      return response.data || [];
    } catch (error) {
      console.error('Failed to load templates:', error);
      return [];
    }
  };

  const loadTemplateForOrder = async (orderId: string) => {
    try {
      const orderRes = await ordersApi.get(orderId);
      const serviceId = orderRes.data?.service_id;
      if (!serviceId) return;

      const tpls = await fetchTemplates(serviceId);
      if (tpls.length > 0) {
        handleTemplateChange(tpls[0].id);
      }
    } catch (error) {
      console.error('Failed to load template for order:', error);
    }
  };

  const loadOrderInfo = async (orderId: string) => {
    try {
      const res = await ordersApi.get(orderId);
      setOrderInfo(res.data || null);
    } catch (error) {
      console.error('Failed to load order info:', error);
      setOrderInfo(null);
    }
  };

  const fetchICD10 = async () => {
    try {
      const response = await refsApi.icd10({ limit: 100 });
      setIcd10(response.data || []);
    } catch (error) {
      console.error('Failed to load ICD-10:', error);
    }
  };

  const fetchViewerUrl = async (orderId: string) => {
    setViewerState({ url: null, loading: true, error: null });
    try {
      const studyRes = await ordersApi.getStudy(orderId);
      const studyInstanceUid = studyRes.data?.study_instance_uid;
      if (!studyInstanceUid) {
        setViewerState({ url: null, loading: false, error: 'Снимки ещё не получены' });
        return;
      }
      try {
        const orthancStudyId = studyRes.data?.orthanc_study_id;
        const viewerRes = await dicomApi.getViewerUrl(studyInstanceUid, orthancStudyId);
        setViewerState({ url: viewerRes.data?.url || null, loading: false, error: null });
      } catch (err: any) {
        const detail = err.response?.data?.detail || 'Orthanc недоступен';
        setViewerState({ url: null, loading: false, error: detail });
      }
    } catch (err: any) {
      if (err.response?.status === 404) {
        setViewerState({ url: null, loading: false, error: 'Снимки ещё не получены' });
      } else {
        setViewerState({ url: null, loading: false, error: 'Ошибка загрузки снимков' });
      }
    }
  };

  const loadAllForOrder = async (orderId: string) => {
    if (!orderId) return;
    form.setFieldValue('order_id', orderId);
    loadOrderInfo(orderId);
    fetchViewerUrl(orderId);
    loadTemplateForOrder(orderId);
  };

  useEffect(() => {
    fetchReports();
    fetchTemplates();
    fetchICD10();
  }, []);

  useEffect(() => {
    const orderId = searchParams.get('order_id');
    if (orderId) {
      openCreate(orderId);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams]);

  const handleSave = async (values: any) => {
    try {
      if (editModal.report) {
        await reportsApi.update(editModal.report.id, values);
        message.success(t('common.success'));
      } else {
        await reportsApi.create(values);
        message.success(t('common.success'));
      }
      setEditModal({ open: false, report: null });
      form.resetFields();
      setSelectedTemplateId(null);
      setViewerState({ url: null, loading: false, error: null });
      setOrderInfo(null);
      fetchReports();
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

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
      await reportsApi.newVersion(reportId);
      message.success('Новая версия создана');
      fetchReports();
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const handleSecondOpinion = async (reportId: string) => {
    try {
      const original = reports.find(r => r.id === reportId);
      await reportsApi.secondOpinion(reportId, {
        order_id: original?.order_id,
        description_text: original?.description_text,
        conclusion_text: original?.conclusion_text,
      });
      message.success(t('reports.secondOpinion') + ' создано');
      fetchReports();
    } catch (error: any) {
      message.error(error.response?.data?.detail || t('common.error'));
    }
  };

  const handleTemplateChange = (templateId: string | undefined) => {
    setSelectedTemplateId(templateId || null);
    if (!templateId) {
      form.setFieldValue(['structured_fields'], undefined);
      return;
    }
    const template = templates.find((tpl: any) => tpl.id === templateId);
    if (template?.fields_schema?.length) {
      const fields: Record<string, any> = {};
      template.fields_schema.forEach((f: any) => { fields[f.field_key] = undefined; });
      form.setFieldValue(['structured_fields'], fields);
    } else {
      form.setFieldValue(['structured_fields'], undefined);
    }
  };

  const renderDynamicFields = (fieldsSchema: any[]) => {
    if (!fieldsSchema || fieldsSchema.length === 0) return null;
    return fieldsSchema.map((field: any) => {
      const namePath = ['structured_fields', field.field_key];
      switch (field.type) {
        case 'textarea':
          return (
            <Form.Item key={field.field_key} name={namePath} label={field.label_ru}>
              <TextArea rows={3} placeholder={field.label_ru} />
            </Form.Item>
          );
        case 'number':
          return (
            <Form.Item key={field.field_key} name={namePath} label={field.label_ru + (field.unit ? ` (${field.unit})` : '')}>
              <InputNumber style={{ width: '100%' }} placeholder={field.label_ru} />
            </Form.Item>
          );
        case 'select':
          return (
            <Form.Item key={field.field_key} name={namePath} label={field.label_ru}>
              <Select placeholder={field.label_ru} allowClear options={field.options?.map((o: any) => ({ value: o, label: o }))} />
            </Form.Item>
          );
        case 'checkbox':
          return (
            <Form.Item key={field.field_key} name={namePath} label={field.label_ru} valuePropName="checked">
              <Checkbox>{field.label_ru}</Checkbox>
            </Form.Item>
          );
        case 'text':
        default:
          return (
            <Form.Item key={field.field_key} name={namePath} label={field.label_ru + (field.unit ? ` (${field.unit})` : '')}>
              <Input placeholder={field.label_ru} />
            </Form.Item>
          );
      }
    });
  };

  const openCreate = (prefilledOrderId?: string) => {
    form.resetFields();
    setSelectedTemplateId(null);
    setViewerState({ url: null, loading: false, error: null });
    setOrderInfo(null);
    if (prefilledOrderId) {
      form.setFieldValue('order_id', prefilledOrderId);
      loadAllForOrder(prefilledOrderId);
    }
    setEditModal({ open: true, report: null });
  };

  const openEdit = (report: any) => {
    form.setFieldsValue({
      order_id: report.order_id,
      protocol_template_id: report.protocol_template_id,
      description_text: report.description_text,
      conclusion_text: report.conclusion_text,
      critical_finding: report.critical_finding,
      diagnosis_icd_codes: report.diagnosis_icd_codes,
    });
    setSelectedTemplateId(report.protocol_template_id || null);
    if (report.structured_fields && typeof report.structured_fields === 'object') {
      form.setFieldValue(['structured_fields'], report.structured_fields);
    } else {
      form.setFieldValue(['structured_fields'], undefined);
    }
    if (report.order_id) {
      loadAllForOrder(report.order_id);
    }
    setEditModal({ open: true, report });
  };

  const closeModal = () => {
    setEditModal({ open: false, report: null });
    form.resetFields();
    setSelectedTemplateId(null);
    setViewerState({ url: null, loading: false, error: null });
    setOrderInfo(null);
  };

  const columns = [
    {
      title: t('orders.patient'),
      key: 'patient',
      render: (_: any, record: any) => (
        <div>
          <span style={{ fontWeight: 500 }}>{record.patient_name || '—'}</span>
          <br />
          <code style={{ fontSize: 10 }}>AN: {record.accession_number}</code>
        </div>
      ),
    },
    {
      title: t('admin.radiologist'),
      dataIndex: 'radiologist_name',
      key: 'doctor',
      width: 150,
    },
    {
      title: t('reports.conclusion'),
      key: 'text',
      ellipsis: true,
      render: (_: any, record: any) => (
        <div>
          <Text ellipsis style={{ maxWidth: 200 }}>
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
      width: 70,
      align: 'center' as const,
      render: (v: string) => <code>v{v}</code>,
    },
    {
      title: t('common.filter'),
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (v: string) => (
        <Tag color={(STATUS_MAP[v] || { color: 'default' }).color}>
          {(STATUS_MAP[v] || { label: v }).label}
        </Tag>
      ),
    },
    {
      title: t('common.edit'),
      key: 'actions',
      width: 250,
      render: (_: any, record: any) => (
        <Space size="small">
          {record.status === 'DRAFT' && (
            <>
              <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>
                {t('common.edit')}
              </Button>
              <Button size="small" type="primary" icon={<CheckCircleOutlined />} onClick={() => handleSign(record.id)}>
                {t('reports.sign')}
              </Button>
            </>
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
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
              {t('reports.create')}
            </Button>
            <Button icon={<ReloadOutlined />} onClick={fetchReports} loading={loading}>
              {t('common.refresh')}
            </Button>
          </Space>
        </Col>
      </Row>

      <Alert
        message={t('reports.title')}
        description="Структурированные радиологические отчеты. Все заключения должны соответствовать стандарту."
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

      <Modal
        title={editModal.report ? t('common.edit') + ' заключения' : t('reports.create')}
        open={editModal.open}
        onCancel={closeModal}
        onOk={() => form.submit()}
        width={1200}
        styles={{ body: { maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', padding: 0 } }}
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Row gutter={0}>
            {/* Левая колонка — данные исследования */}
            <Col span={6} style={{ borderRight: '1px solid #f0f0f0', padding: 16 }}>
              <Title level={5}>{t('orders.title')}</Title>
              {orderInfo ? (
                <Descriptions column={1} size="small" style={{ marginBottom: 12 }}>
                  <Descriptions.Item label="Пациент">{orderInfo.patient_name || '—'}</Descriptions.Item>
                  <Descriptions.Item label="AN">{orderInfo.accession_number || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Услуга">{orderInfo.service_name || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Модальность">{orderInfo.modality || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Приоритет">{orderInfo.priority || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Финансирование">{orderInfo.financing_type || '—'}</Descriptions.Item>
                </Descriptions>
              ) : (
                <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>Нет данных о направлении</Text>
              )}
              <Form.Item name="order_id" label="ID направления" rules={[{ required: true }]}>
                <Input placeholder="ID направления" disabled={!!editModal.report || !!searchParams.get('order_id')}
                  onChange={(e) => {
                    if (e.target.value && !editModal.report) {
                      loadAllForOrder(e.target.value);
                    }
                  }} />
              </Form.Item>
              <Form.Item name="protocol_template_id" label={t('reports.protocolTemplate')}>
                <Select
                  placeholder={t('reports.protocolTemplate')}
                  allowClear
                  options={templates.map((tpl: any) => ({ value: tpl.id, label: tpl.name_ru }))}
                  onChange={handleTemplateChange}
                />
              </Form.Item>
              {editModal.report && (
                <div>
                  <Divider />
                  <Text type="secondary">{t('reports.version')}: <code>v{editModal.report.version}</code></Text>
                  <br />
                  <Text type="secondary">{t('common.filter')}: <Tag>{STATUS_MAP[editModal.report.status]?.label}</Tag></Text>
                </div>
              )}
            </Col>

            {/* Центральная колонка — вьюер + описание */}
            <Col span={10} style={{ borderRight: '1px solid #f0f0f0', padding: 16 }}>
              {viewerState.loading && <Spin tip="Загрузка вьюера..." style={{ display: 'block', margin: '8px 0' }} />}
              {viewerState.error && <Alert message={viewerState.error} type="warning" showIcon style={{ marginBottom: 8 }} />}
              {viewerState.url && (
                <div style={{ marginBottom: 12 }}>
                  <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                    Stone Web Viewer · Orthanc
                  </Text>
                  <iframe
                    src={viewerState.url}
                    style={{ width: '100%', height: 280, border: '1px solid #f0f0f0', borderRadius: 4 }}
                    title="DICOM Viewer"
                  />
                </div>
              )}
              <Title level={5}>{t('reports.description')}</Title>
              <Form.Item name="description_text" label={t('reports.description')}>
                <TextArea
                  rows={8}
                  placeholder="Структурированное описание исследования..."
                  style={{ fontFamily: 'var(--font-main)', fontSize: 13 }}
                />
              </Form.Item>
              <Form.Item name="conclusion_text" label={t('reports.conclusion')} rules={[{ required: true }]}>
                <TextArea
                  rows={5}
                  placeholder="Заключение радиолога..."
                  style={{ fontFamily: 'var(--font-main)', fontSize: 13 }}
                />
              </Form.Item>
              {(() => {
                const template = templates.find((tpl: any) => tpl.id === selectedTemplateId);
                const schema = template?.fields_schema;
                if (schema && schema.length > 0) {
                  return (
                    <>
                      <Divider orientation="left" style={{ fontSize: 12 }}>{template.name_ru}</Divider>
                      {renderDynamicFields(schema)}
                    </>
                  );
                }
                return (
                  <Form.Item name="structured_fields" label={t('reports.structuredFields')}>
                    <Input placeholder='{"field": "value"}' />
                  </Form.Item>
                );
              })()}
            </Col>

            {/* Правая колонка — диагноз + подпись */}
            <Col span={8} style={{ padding: 16 }}>
              <Title level={5}>{t('reports.diagnosisCodes')}</Title>
              <Form.Item name="diagnosis_icd_codes" label={t('reports.diagnosisCodes')}>
                <Select
                  mode="tags"
                  placeholder="Выберите коды МКБ-10"
                  style={{ width: '100%' }}
                  options={icd10.map((c: any) => ({ value: c.code, label: `${c.code} — ${c.name_ru}` }))}
                  filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
                />
              </Form.Item>
              <Form.Item name="critical_finding" label={t('reports.criticalFinding')} initialValue={false}>
                <Select options={[
                  { value: false, label: 'Нет' },
                  { value: true, label: 'Да — требует немедленной связи' },
                ]} />
              </Form.Item>
              <Divider />
              {editModal.report?.content_hash && (
                <div>
                  <Text type="secondary">{t('reports.hash')}:</Text>
                  <br />
                  <code style={{ fontSize: 9, wordBreak: 'break-all' }}>{editModal.report.content_hash}</code>
                </div>
              )}
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
};
