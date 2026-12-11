import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api, { errMsg } from '../../api/client';
import DashboardLayout from '../../components/DashboardLayout';
import { ServiceFormModal } from '../../components/admin/AdminModals';
import { fmtMoney } from '../../utils/format';
import { getServiceDescription } from '../../utils/serviceDescriptions';
import { SERVICE_TYPE_LABELS } from '../../utils/adminHelpers';

const TYPE_PILLS = [
  { key: '', label: 'Tất cả' },
  { key: 'Combo', label: 'Combo' },
  { key: 'CatGoi', label: 'Cắt gội' },
  { key: 'UonToc', label: 'Uốn tóc' },
  { key: 'NhuomToc', label: 'Nhuộm tóc' },
];

export default function ServicesAdmin() {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [dataState, setDataState] = useState({
    loaded: false,
    services: [],
    error: '',
  });
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showHidden, setShowHidden] = useState(true);
  const [submittingId, setSubmittingId] = useState(null);

  const [modalState, setModalState] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/admin/services')
      .then(({ data }) => {
        if (cancelled) return;
        setDataState({
          loaded: true,
          services: Array.isArray(data) ? data : [],
          error: '',
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setDataState((prev) => ({
          ...prev,
          loaded: true,
          error: errMsg(err),
        }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Refetch âm thầm không ẩn bảng hay bật loading toàn trang
  const silentRefetch = useCallback(() => {
    api
      .get('/admin/services')
      .then(({ data }) => {
        if (!mountedRef.current) return;
        setDataState({
          loaded: true,
          services: Array.isArray(data) ? data : [],
          error: '',
        });
      })
      .catch(() => {
        // Giữ nguyên dữ liệu đã cập nhật tại chỗ nếu refetch nền gặp lỗi tạm thời
      });
  }, []);

  const loading = !dataState.loaded;
  const services = useMemo(() => dataState.services, [dataState.services]);
  const error = actionError || dataState.error;

  const hiddenCount = useMemo(
    () => services.filter((s) => Number(s.TrangThaiDV) === 0).length,
    [services]
  );

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (!showHidden && Number(s.TrangThaiDV) === 0) return false;
      if (typeFilter && s.LoaiDV !== typeFilter) return false;
      if (q) {
        const name = String(s.TenDV || '').toLowerCase();
        const desc = getServiceDescription(s).toLowerCase();
        if (!name.includes(q) && !desc.includes(q)) return false;
      }
      return true;
    });
  }, [services, showHidden, typeFilter, search]);

  const handleToggleStatus = async (srv) => {
    const nextStatus = Number(srv.TrangThaiDV) === 1 ? 0 : 1;
    setSubmittingId(srv.MaDV);
    setActionError('');
    try {
      const { data } = await api.patch(`/admin/services/${srv.MaDV}/status`, {
        trangThai: nextStatus,
      });
      const updated = data?.service || { TrangThaiDV: nextStatus };
      setDataState((prev) => ({
        ...prev,
        services: prev.services.map((item) =>
          item.MaDV === srv.MaDV ? { ...item, ...updated } : item
        ),
      }));
      silentRefetch();
    } catch (err) {
      setActionError(errMsg(err));
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDelete = async (srv) => {
    const ok = window.confirm(
      `Xóa dịch vụ "${srv.TenDV}"?\nChỉ xóa được dịch vụ chưa có lịch hẹn nào. Không thể hoàn tác.`
    );
    if (!ok) return;
    setSubmittingId(srv.MaDV);
    setActionError('');
    try {
      await api.delete(`/admin/services/${srv.MaDV}`);
      setDataState((prev) => ({
        ...prev,
        services: prev.services.filter((item) => item.MaDV !== srv.MaDV),
      }));
      silentRefetch();
    } catch (err) {
      setActionError(errMsg(err));
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <DashboardLayout allowedRoles={['QUANLY', 'ADMIN']}>
      <header className="db-page-head">
        <div>
          <h1 className="db-page-title">Dịch vụ</h1>
          <p className="db-page-sub">
            Dịch vụ không bị xóa hẳn. Khi ẩn, khách không còn thấy để đặt, lịch cũ vẫn giữ nguyên.
          </p>
        </div>

        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={() => setModalState({ service: null })}
        >
          Thêm dịch vụ
        </button>
      </header>

      <div className="db-filter-row" style={{ marginBottom: '1.25rem' }}>
        <div className="db-filter-group">
          <label className="db-filter-label" htmlFor="srv-search">
            Tìm theo tên
          </label>
          <input
            id="srv-search"
            type="text"
            className="db-input db-input-search"
            placeholder="Ví dụ: The Signature"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="db-filter-group">
          <span className="db-filter-label">Loại dịch vụ</span>
          <div className="db-segmented">
            {TYPE_PILLS.map((pill) => (
              <button
                key={pill.key || 'all'}
                type="button"
                className={`db-seg-btn ${typeFilter === pill.key ? 'active' : ''}`}
                onClick={() => setTypeFilter(pill.key)}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <label className="db-checkbox-wrap">
          <input
            type="checkbox"
            checked={showHidden}
            onChange={(e) => setShowHidden(e.target.checked)}
          />
          <span>Hiện cả dịch vụ đã ẩn</span>
        </label>
      </div>

      {error && (
        <div className="db-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="db-btn db-btn-sm db-btn-outline"
            onClick={() => {
              setActionError('');
              silentRefetch();
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      <div className="db-table-card">
        <div className="db-table-wrap">
          <table className="db-table">
            <thead>
              <tr>
                <th>Tên dịch vụ</th>
                <th>Loại</th>
                <th className="db-cell-num">Đơn giá</th>
                <th className="db-cell-num">Thời lượng</th>
                <th className="db-cell-num">Cọc giữ chỗ (30%)</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="db-empty-cell">
                    Đang tải danh sách dịch vụ...
                  </td>
                </tr>
              ) : filteredServices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="db-empty-cell">
                    Không tìm thấy dịch vụ nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                filteredServices.map((srv) => {
                  const active = Number(srv.TrangThaiDV) === 1;
                  const deposit30 = Math.round((Number(srv.DonGia) || 0) * 0.3);
                  const isBusy = submittingId === srv.MaDV;

                  return (
                    <tr key={srv.MaDV}>
                      <td>
                        <div className="db-cell-main">{srv.TenDV}</div>
                        <div className="db-cell-sub">
                          {getServiceDescription(srv)}
                        </div>
                      </td>
                      <td>{SERVICE_TYPE_LABELS[srv.LoaiDV] || srv.LoaiDV}</td>
                      <td className="db-cell-num">{fmtMoney(srv.DonGia)}</td>
                      <td className="db-cell-num">{srv.ThoiLuongPhut} phút</td>
                      <td className="db-cell-num">{fmtMoney(deposit30)}</td>
                      <td>
                        <span className={`db-badge ${active ? 'green' : 'muted'}`}>
                          {active ? 'Đang phục vụ' : 'Đã ẩn'}
                        </span>
                      </td>
                      <td>
                        <div className="db-actions-cell">
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-outline"
                            onClick={() => setModalState({ service: srv })}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className={`db-btn db-btn-sm ${
                              active ? 'db-btn-danger-outline' : 'db-btn-outline'
                            }`}
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(srv)}
                          >
                            {isBusy
                              ? 'Đang xử lý...'
                              : active
                                ? 'Ẩn dịch vụ'
                                : 'Hiện lại'}
                          </button>
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-danger-outline"
                            disabled={isBusy}
                            onClick={() => handleDelete(srv)}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="db-table-footer">
          <span>
            {services.length} dịch vụ, {hiddenCount} đang ẩn
          </span>
          <span>Cọc giữ chỗ tính trên giá hiện tại, trước giảm giá.</span>
        </div>
      </div>

      <div className="db-info-banner">
        <strong>Đổi giá có ảnh hưởng gì?</strong> Giá mới chỉ áp dụng cho lịch đặt từ lúc đổi. Lịch đã đặt giữ nguyên giá và thời lượng tại thời điểm đặt.
      </div>

      {modalState && (
        <ServiceFormModal
          service={modalState.service}
          onClose={() => setModalState(null)}
          onSuccess={(savedService) => {
            const isEdit = Boolean(modalState.service);
            setModalState(null);
            if (savedService && savedService.MaDV) {
              setDataState((prev) => ({
                ...prev,
                services: isEdit
                  ? prev.services.map((item) =>
                      item.MaDV === savedService.MaDV
                        ? { ...item, ...savedService }
                        : item
                    )
                  : [...prev.services, savedService],
              }));
            }
            silentRefetch();
          }}
        />
      )}
    </DashboardLayout>
  );
}
