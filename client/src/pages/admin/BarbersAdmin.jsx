import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api, { errMsg } from '../../api/client';
import DashboardLayout from '../../components/DashboardLayout';
import { BarberFormModal } from '../../components/admin/AdminModals';
import { getInitials } from '../../utils/format';

const STATUS_PILLS = [
  { key: '', label: 'Tất cả' },
  { key: 'DANGLAMVIEC', label: 'Đang làm việc' },
  { key: 'DANGHIVIEC', label: 'Đã nghỉ việc' },
];

function BarberAvatar({ barber, active }) {
  const [broken, setBroken] = useState(false);
  const src = barber.AnhDaiDien;

  return (
    <div className={`db-barber-avatar ${active ? '' : 'inactive'}`}>
      {src && !broken ? (
        <img
          src={src}
          alt={barber.HoTen}
          onError={() => setBroken(true)}
        />
      ) : (
        getInitials(barber.HoTen)
      )}
    </div>
  );
}

export default function BarbersAdmin() {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [dataState, setDataState] = useState({
    loaded: false,
    barbers: [],
    error: '',
  });
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [submittingId, setSubmittingId] = useState(null);

  const [modalState, setModalState] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/admin/barbers')
      .then(({ data }) => {
        if (cancelled) return;
        setDataState({
          loaded: true,
          barbers: Array.isArray(data) ? data : [],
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

  // Refetch âm thầm không ẩn bảng hay làm giật layout
  const silentRefetch = useCallback(() => {
    api
      .get('/admin/barbers')
      .then(({ data }) => {
        if (!mountedRef.current) return;
        setDataState({
          loaded: true,
          barbers: Array.isArray(data) ? data : [],
          error: '',
        });
      })
      .catch(() => {
        // Giữ nguyên dữ liệu đã cập nhật tại chỗ nếu refetch nền gặp lỗi tạm thời
      });
  }, []);

  const loading = !dataState.loaded;
  const barbers = useMemo(() => dataState.barbers, [dataState.barbers]);
  const error = actionError || dataState.error;

  const workingCount = useMemo(
    () => barbers.filter((b) => b.TrangThaiLamViec === 'DANGLAMVIEC').length,
    [barbers]
  );

  const filteredBarbers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return barbers.filter((b) => {
      if (statusFilter && b.TrangThaiLamViec !== statusFilter) return false;
      if (q) {
        const name = String(b.HoTen || '').toLowerCase();
        const phone = String(b.SoDienThoai || '').toLowerCase();
        const spec = String(b.ChuyenMon || '').toLowerCase();
        if (!name.includes(q) && !phone.includes(q) && !spec.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [barbers, statusFilter, search]);

  const handleToggleStatus = async (barber) => {
    const nextStatus =
      barber.TrangThaiLamViec === 'DANGLAMVIEC' ? 'DANGHIVIEC' : 'DANGLAMVIEC';
    setSubmittingId(barber.MaTho);
    setActionError('');
    try {
      const { data } = await api.patch(`/admin/barbers/${barber.MaTho}/status`, {
        trangThaiLamViec: nextStatus,
      });
      const updated = data?.barber || {
        TrangThaiLamViec: nextStatus,
        TaiKhoanHoatDong: nextStatus === 'DANGLAMVIEC' ? 1 : 0,
      };
      setDataState((prev) => ({
        ...prev,
        barbers: prev.barbers.map((item) =>
          item.MaTho === barber.MaTho ? { ...item, ...updated } : item
        ),
      }));
      silentRefetch();
    } catch (err) {
      setActionError(errMsg(err));
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDelete = async (barber) => {
    const ok = window.confirm(
      `Xóa thợ "${barber.HoTen}"?\nChỉ xóa được thợ chưa có lịch hẹn nào, tài khoản đăng nhập của thợ cũng bị xóa. Không thể hoàn tác.`
    );
    if (!ok) return;
    setSubmittingId(barber.MaTho);
    setActionError('');
    try {
      await api.delete(`/admin/barbers/${barber.MaTho}`);
      setDataState((prev) => ({
        ...prev,
        barbers: prev.barbers.filter((item) => item.MaTho !== barber.MaTho),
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
          <h1 className="db-page-title">Thợ cắt tóc</h1>
          <p className="db-page-sub">
            Thợ nghỉ việc bị khóa đăng nhập và ẩn khỏi trang đặt lịch. Lịch sử lịch hẹn và doanh thu vẫn được giữ.
          </p>
        </div>

        <button
          type="button"
          className="db-btn db-btn-primary"
          onClick={() => setModalState({ barber: null })}
        >
          Thêm thợ cắt tóc
        </button>
      </header>

      <div className="db-filter-row" style={{ marginBottom: '1.25rem' }}>
        <div className="db-filter-group">
          <label className="db-filter-label" htmlFor="brb-search">
            Tìm theo tên hoặc số điện thoại
          </label>
          <input
            id="brb-search"
            type="text"
            className="db-input db-input-search"
            placeholder="Ví dụ: 0900000011"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="db-filter-group">
          <span className="db-filter-label">Trạng thái làm việc</span>
          <div className="db-segmented">
            {STATUS_PILLS.map((pill) => (
              <button
                key={pill.key || 'all'}
                type="button"
                className={`db-seg-btn ${statusFilter === pill.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(pill.key)}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="db-error-banner" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="db-btn db-btn-sm db-btn-outline"
            onClick={() => {
              setActionError('');
              if (dataState.error) silentRefetch();
            }}
          >
            {dataState.error ? 'Thử lại' : 'Đóng'}
          </button>
        </div>
      )}

      <div className="db-table-card">
        <div className="db-table-wrap">
          <table className="db-table">
            <thead>
              <tr>
                <th>Thợ</th>
                <th>Liên hệ</th>
                <th>Chuyên môn</th>
                <th>Kinh nghiệm</th>
                <th>Làm việc</th>
                <th>Tài khoản</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="db-empty-cell">
                    Đang tải danh sách thợ...
                  </td>
                </tr>
              ) : filteredBarbers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="db-empty-cell">
                    Không tìm thấy thợ cắt tóc phù hợp.
                  </td>
                </tr>
              ) : (
                filteredBarbers.map((b) => {
                  const isWorking = b.TrangThaiLamViec === 'DANGLAMVIEC';
                  const isAccountActive = Number(b.TaiKhoanHoatDong) === 1;
                  const isBusy = submittingId === b.MaTho;

                  return (
                    <tr key={b.MaTho}>
                      <td>
                        <div className="db-barber-cell">
                          <BarberAvatar
                            key={`${b.MaTho}-${b.AnhDaiDien || ''}`}
                            barber={b}
                            active={isWorking}
                          />
                          <div>
                            <div className="db-cell-main">{b.HoTen}</div>
                            <div className="db-cell-sub">Mã thợ #T{b.MaTho}</div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div>{b.SoDienThoai}</div>
                        <div className="db-cell-sub">
                          {b.Email || 'Chưa có email'}
                        </div>
                      </td>

                      <td>{b.ChuyenMon}</td>
                      <td>{b.SoNamKN} năm</td>

                      <td>
                        <span className={`db-badge ${isWorking ? 'green' : 'muted'}`}>
                          {isWorking ? 'Đang làm việc' : 'Đã nghỉ việc'}
                        </span>
                      </td>

                      <td>
                        <span
                          style={{
                            fontWeight: 600,
                            color: isAccountActive ? '#2c2721' : '#b42323',
                          }}
                        >
                          {isAccountActive ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>

                      <td>
                        <div className="db-actions-cell">
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-outline"
                            onClick={() => setModalState({ barber: b })}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className={`db-btn db-btn-sm ${
                              isWorking ? 'db-btn-danger-outline' : 'db-btn-outline'
                            }`}
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(b)}
                          >
                            {isBusy
                              ? 'Đang xử lý...'
                              : isWorking
                                ? 'Cho nghỉ việc'
                                : 'Kích hoạt lại'}
                          </button>
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-danger-outline"
                            disabled={isBusy}
                            onClick={() => handleDelete(b)}
                          >
                            Xóa
                          </button>
                          <button
                            type="button"
                            className="db-btn db-btn-sm db-btn-danger-outline"
                            disabled={isBusy}
                            onClick={() => handleDelete(b)}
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
            {barbers.length} thợ, {workingCount} đang làm việc
          </span>
          <span>Ca làm việc 08:30 đến 22:30 được tạo tự động cho 15 ngày tới.</span>
        </div>
      </div>

      <div className="db-info-banner">
        <strong>Kích hoạt lại thợ.</strong> Tài khoản được mở khóa và hệ thống tự tạo lại ca làm việc cho 15 ngày tới.
      </div>

      {modalState && (
        <BarberFormModal
          barber={modalState.barber}
          onClose={() => setModalState(null)}
          onSuccess={(savedBarber) => {
            const isEdit = Boolean(modalState.barber);
            setModalState(null);
            if (savedBarber && savedBarber.MaTho) {
              setDataState((prev) => ({
                ...prev,
                barbers: isEdit
                  ? prev.barbers.map((item) =>
                      item.MaTho === savedBarber.MaTho
                        ? { ...item, ...savedBarber }
                        : item
                    )
                  : [...prev.barbers, savedBarber],
              }));
            }
            silentRefetch();
          }}
        />
      )}
    </DashboardLayout>
  );
}
