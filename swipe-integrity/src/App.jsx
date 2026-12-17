import { useEffect, useRef, useState } from "react";
import { sourceArticle, questionOptions } from "./data.js";
import {
  fetchLeaderboard,
  getAdminSession,
  requestAdminPasswordReset,
  signInAdmin,
  signOutAdmin,
  submitLeaderboardScore,
  updateAdminPassword,
} from "./supabase.js";
import "./App.css";

const ROWS = 6;
const COLUMNS = 4;
const TILE_COUNT = ROWS * COLUMNS;
const IMAGE = "/puzzle-reference.png";

function shuffledTiles() {
  const tiles = Array.from({ length: TILE_COUNT }, (_, index) => index);
  for (let index = tiles.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [tiles[index], tiles[swapIndex]] = [tiles[swapIndex], tiles[index]];
  }
  return tiles;
}

function tileStyle(tile) {
  const row = Math.floor(tile / COLUMNS);
  const column = tile % COLUMNS;
  return {
    backgroundImage: `url("${IMAGE}")`,
    backgroundPosition: `${(column / (COLUMNS - 1)) * 100}% ${(row / (ROWS - 1)) * 100}%`,
  };
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function PuzzleImage({ className = "" }) {
  return <img className={className} src={IMAGE} alt="Ảnh gợi ý xếp hình về Tổng Bí thư Nguyễn Phú Trọng" />;
}

function Leaderboard({ entries, error = "", loading = false }) {
  return (
    <section className="leaderboard" aria-labelledby="leaderboard-title">
      <div className="leaderboard-heading">
        <div className="eyebrow"><span className="eyebrow-dot" /> THÀNH TÍCH</div>
        <h2 id="leaderboard-title">Bảng xếp hạng</h2>
        <p>Ba người chơi hoàn thành nhanh nhất</p>
      </div>
      {error && <p className="leaderboard-error" role="alert">{error}</p>}
      {loading ? (
        <p className="leaderboard-empty">Đang tải bảng xếp hạng...</p>
      ) : entries.length === 0 ? (
        !error && <p className="leaderboard-empty">Chưa có thành tích nào. Hãy là người đầu tiên!</p>
      ) : (
        <ol className="leaderboard-list">
          {entries.map((entry, index) => (
            <li className={`leaderboard-entry leaderboard-rank-${index + 1}`} key={entry.id}>
              <span className="leaderboard-rank">{index + 1}</span>
              <strong className="leaderboard-name">{entry.name}</strong>
              <span className="leaderboard-time">{formatTime(entry.timeSeconds)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function App() {
  const isAdminRoute = window.location.pathname.replace(/\/+$/, "") === "/admin";
  const isPasswordResetRoute = window.location.pathname.replace(/\/+$/, "") === "/admin/reset-password";
  const needsAdminAuth = isAdminRoute || isPasswordResetRoute;
  const [screen, setScreen] = useState("question");
  const [answerFeedback, setAnswerFeedback] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [pieceOrder, setPieceOrder] = useState(shuffledTiles);
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [drag, setDrag] = useState(null);
  const [dragOverSlot, setDragOverSlot] = useState(null);
  const [placed, setPlaced] = useState(() => Array(TILE_COUNT).fill(null));
  const [playerName, setPlayerName] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [placementFeedback, setPlacementFeedback] = useState("");
  const [scoreSubmissionError, setScoreSubmissionError] = useState("");
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [finalResults, setFinalResults] = useState(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [finalizationError, setFinalizationError] = useState("");
  const [adminSession, setAdminSession] = useState({ loading: needsAdminAuth, user: null, error: "" });
  const [adminCredentials, setAdminCredentials] = useState({ email: "", password: "" });
  const [passwordResetMessage, setPasswordResetMessage] = useState("");
  const [passwordResetError, setPasswordResetError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [isRequestingPasswordReset, setIsRequestingPasswordReset] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordResetComplete, setPasswordResetComplete] = useState(false);
  const resultRecordedRef = useRef(false);
  const dragRef = useRef(null);
  const startedAtRef = useRef(null);
  const completed = placed.every((piece) => piece !== null);
  const placedCount = placed.filter((piece) => piece !== null).length;
  const placementFeedbackKind = placementFeedback.startsWith("Chính xác")
    ? "is-success"
    : placementFeedback.startsWith("Mảnh này") || placementFeedback.startsWith("Ô này")
      ? "is-error"
      : "";

  useEffect(() => {
    if (!needsAdminAuth) return undefined;
    let active = true;
    getAdminSession()
      .then((result) => {
        if (active) setAdminSession({ ...result, loading: false });
      })
      .catch((error) => {
        console.error("Không thể khôi phục phiên admin.", error);
        if (active) {
          setAdminSession({
            user: null,
            error: "Không thể kiểm tra đăng nhập. Hãy tải lại trang.",
            loading: false,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [needsAdminAuth]);

  useEffect(() => {
    if (screen !== "puzzle" || completed || startedAtRef.current === null) return undefined;
    const timerId = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);
    return () => window.clearInterval(timerId);
  }, [screen, completed]);

  const selectAnswer = (option) => {
    if (answerFeedback.startsWith("Đúng")) return;
    if (!playerName.trim()) {
      setAnswerFeedback("Nhập tên người chơi trước khi bắt đầu nhé.");
      return;
    }
    if (option.correct) {
      setAnswerFeedback(`Đúng! Ảnh gợi ý đã mở. Bắt đầu thử thách ${TILE_COUNT} mảnh nhé.`);
    } else {
      setAnswerFeedback("Chưa chính xác — thử lại nhé. Đọc kỹ câu trích dẫn gợi ý.");
    }
  };

  const placePiece = (tile, slot) => {
    if (tile === null || completed) return;
    if (placed[slot] !== null) {
      setPlacementFeedback("Ô này đã có mảnh ghép. Hãy chọn một ô còn trống.");
      return;
    }
    if (tile !== slot) {
      setPlacementFeedback("Mảnh này chưa khớp vị trí. Hãy thử một ô khác.");
      return;
    }

    setPlaced((current) => current.map((piece, index) => index === slot ? tile : piece));
    setSelectedPiece(null);
    setPlacementFeedback("Chính xác! Mảnh ghép đã khớp vị trí.");
    if (placedCount + 1 === TILE_COUNT && startedAtRef.current !== null) {
      setElapsedSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }
  };

  const selectPiece = (tile) => {
    if (placed.includes(tile)) return;
    setSelectedPiece(tile);
    setPlacementFeedback("Đã chọn mảnh ghép. Chạm vào vị trí phù hợp trên bàn.");
  };

  const handlePointerDown = (event, tile) => {
    if (placed.includes(tile)) return;
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const activeDrag = {
      tile,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
      width: bounds.width,
      height: bounds.height,
      moved: false,
    };
    dragRef.current = activeDrag;
    setDrag(activeDrag);
    setSelectedPiece(null);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const currentDrag = dragRef.current;
    if (!currentDrag || currentDrag.pointerId !== event.pointerId) return;
    const moved = currentDrag.moved
      || Math.hypot(event.clientX - currentDrag.startX, event.clientY - currentDrag.startY) > 7;
    const updatedDrag = { ...currentDrag, x: event.clientX, y: event.clientY, moved };
    dragRef.current = updatedDrag;
    setDrag(updatedDrag);

    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-puzzle-slot]");
    const slot = target ? Number(target.dataset.puzzleSlot) : null;
    setDragOverSlot(slot !== null && placed[slot] === null ? slot : null);
  };

  const handlePointerUp = (event) => {
    const currentDrag = dragRef.current;
    if (!currentDrag || currentDrag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    setDragOverSlot(null);

    if (!currentDrag.moved) {
      selectPiece(currentDrag.tile);
      return;
    }

    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-puzzle-slot]");
    if (!target) {
      setPlacementFeedback("Thả mảnh ghép vào một ô trống trên bàn.");
      return;
    }
    placePiece(currentDrag.tile, Number(target.dataset.puzzleSlot));
  };

  const cancelDrag = (event) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    setDragOverSlot(null);
  };

  const startPuzzle = () => {
    startedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setScreen("puzzle");
    setAnswerFeedback("");
  };

  const showResult = async () => {
    if (resultRecordedRef.current) {
      setScreen("result");
      return;
    }

    resultRecordedRef.current = true;
    setIsSavingResult(true);
    try {
      const submission = await submitLeaderboardScore(playerName.trim(), elapsedSeconds);
      if (submission.error) {
        setScoreSubmissionError(submission.error);
      }
    } catch (error) {
      console.error("Không thể gửi kết quả lên bảng xếp hạng.", error);
      setScoreSubmissionError("Không gửi được kết quả lên bảng xếp hạng. Vui lòng kiểm tra kết nối.");
    } finally {
      setIsSavingResult(false);
      setScreen("result");
    }
  };

  const replay = () => {
    startedAtRef.current = null;
    resultRecordedRef.current = false;
    setScreen("question");
    setAnswerFeedback("");
    setShowHint(false);
    setPieceOrder(shuffledTiles());
    setSelectedPiece(null);
    setDrag(null);
    dragRef.current = null;
    setPlaced(Array(TILE_COUNT).fill(null));
    setPlayerName("");
    setElapsedSeconds(0);
    setPlacementFeedback("");
  };

  const handleAdminLogin = async (event) => {
    event.preventDefault();
    setPasswordResetMessage("");
    setPasswordResetError("");
    setAdminSession({ loading: true, user: null, error: "" });
    try {
      const result = await signInAdmin(adminCredentials.email.trim(), adminCredentials.password);
      setAdminSession({ ...result, loading: false });
      if (!result.error) setAdminCredentials((current) => ({ ...current, password: "" }));
    } catch (error) {
      console.error("Không thể đăng nhập admin.", error);
      setAdminSession({
        loading: false,
        user: null,
        error: "Không thể kết nối để đăng nhập. Hãy kiểm tra mạng rồi thử lại.",
      });
    }
  };

  const handleSendPasswordReset = async () => {
    const email = adminCredentials.email.trim();
    setPasswordResetMessage("");
    setPasswordResetError("");
    if (!email) {
      setPasswordResetError("Nhập email admin trước khi yêu cầu đặt lại mật khẩu.");
      return;
    }

    setIsRequestingPasswordReset(true);
    try {
      const redirectTo = `${window.location.origin}/admin/reset-password`;
      const result = await requestAdminPasswordReset(email, redirectTo);
      if (result.error) {
        setPasswordResetError(result.error);
      } else {
        setPasswordResetMessage("Nếu email hợp lệ, Supabase sẽ gửi link đặt lại mật khẩu.");
      }
    } catch (error) {
      console.error("Không thể yêu cầu đặt lại mật khẩu.", error);
      setPasswordResetError("Không thể gửi yêu cầu. Hãy kiểm tra kết nối rồi thử lại.");
    } finally {
      setIsRequestingPasswordReset(false);
    }
  };

  const handlePasswordReset = async (event) => {
    event.preventDefault();
    setPasswordResetError("");
    if (newPassword !== confirmNewPassword) {
      setPasswordResetError("Hai mật khẩu nhập lại không khớp.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const result = await updateAdminPassword(newPassword);
      if (result.error) {
        setPasswordResetError(result.error);
      } else {
        setPasswordResetComplete(true);
      }
    } catch (error) {
      console.error("Không thể cập nhật mật khẩu admin.", error);
      setPasswordResetError("Không thể đổi mật khẩu. Hãy thử lại.");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleAdminLogout = async () => {
    try {
      const result = await signOutAdmin();
      setAdminSession({ loading: false, user: null, error: result.error });
      setFinalResults(null);
    } catch (error) {
      console.error("Không thể đăng xuất admin.", error);
      setAdminSession((current) => ({
        ...current,
        error: "Không thể đăng xuất. Hãy tải lại trang.",
      }));
    }
  };

  const finishGame = async () => {
    if (!adminSession.user) return;
    setIsFinalizing(true);
    setFinalizationError("");
    try {
      const result = await fetchLeaderboard();
      if (result.error) {
        setFinalizationError(result.error);
      } else {
        setFinalResults({
          entries: result.entries,
          capturedAt: new Date().toLocaleString("vi-VN"),
        });
      }
    } catch (error) {
      console.error("Không thể chốt bảng xếp hạng.", error);
      setFinalizationError("Không thể tải bảng xếp hạng để chốt kết quả. Hãy thử lại.");
    } finally {
      setIsFinalizing(false);
    }
  };

  if (isAdminRoute) {
    return (
      <main className="app-shell">
        <header className="topline">
          <div className="brand">
            <span className="brand-mark">✳</span>
            <span>THỬ THÁCH <b>LIÊM CHÍNH</b></span>
          </div>
          <span className="edition">ĐIỀU KHIỂN</span>
        </header>
        <section className="admin-screen">
          <div className="eyebrow"><span className="eyebrow-dot" /> CHỐT THÀNH TÍCH</div>
          <h1>Kết thúc<br /><em>trò chơi.</em></h1>
          {adminSession.loading ? (
            <p className="admin-description" role="status">Đang kiểm tra đăng nhập...</p>
          ) : !adminSession.user ? (
            <form className="admin-login" onSubmit={handleAdminLogin}>
              <p className="admin-description">Đăng nhập bằng tài khoản admin đã được cấp quyền trong Supabase.</p>
              <div className="solo-name-field">
                <label htmlFor="admin-email">EMAIL ADMIN</label>
                <input
                  autoComplete="username"
                  id="admin-email"
                  onChange={(event) => setAdminCredentials((current) => ({ ...current, email: event.target.value }))}
                  required
                  type="email"
                  value={adminCredentials.email}
                />
              </div>
              <button
                className="admin-recovery"
                disabled={isRequestingPasswordReset}
                onClick={handleSendPasswordReset}
                type="button"
              >
                {isRequestingPasswordReset ? "ĐANG GỬI LINK..." : "QUÊN MẬT KHẨU?"}
              </button>
              {passwordResetMessage && <p className="admin-notice" role="status">{passwordResetMessage}</p>}
              {passwordResetError && <p className="leaderboard-error" role="alert">{passwordResetError}</p>}
              <div className="solo-name-field">
                <label htmlFor="admin-password">MẬT KHẨU</label>
                <input
                  autoComplete="current-password"
                  id="admin-password"
                  onChange={(event) => setAdminCredentials((current) => ({ ...current, password: event.target.value }))}
                  required
                  type="password"
                  value={adminCredentials.password}
                />
              </div>
              {adminSession.error && <p className="leaderboard-error" role="alert">{adminSession.error}</p>}
              <button className="primary-button admin-finish-button" disabled={adminSession.loading} type="submit">
                ĐĂNG NHẬP
              </button>
            </form>
          ) : (
            <>
              <div className="admin-userbar">
                <span>Admin: {adminSession.user.email}</span>
                <button className="admin-signout" onClick={handleAdminLogout} type="button">ĐĂNG XUẤT</button>
              </div>
              {!finalResults ? (
                <>
                  <p className="admin-description">
                    Bấm nút để lấy top 3 người đã hoàn thành nhanh nhất tại thời điểm này.
                    Người chơi vẫn có thể tiếp tục chơi; bảng đã chốt sẽ không tự thay đổi.
                  </p>
                  {finalizationError && <p className="leaderboard-error" role="alert">{finalizationError}</p>}
                  <button className="primary-button admin-finish-button" disabled={isFinalizing} onClick={finishGame}>
                    {isFinalizing ? "ĐANG LẤY KẾT QUẢ..." : "KẾT THÚC & CÔNG BỐ TOP 3"}
                  </button>
                </>
              ) : (
                <>
                  <p className="admin-description">Kết quả được chốt lúc {finalResults.capturedAt}.</p>
                  <Leaderboard entries={finalResults.entries} />
                </>
              )}
            </>
          )}
        </section>
        <footer className="page-footer"><span>THỬ THÁCH LIÊM CHÍNH</span><span>BẢNG KẾT QUẢ ĐÃ CHỐT <b>✳</b></span></footer>
      </main>
    );
  }

  if (isPasswordResetRoute) {
    return (
      <main className="app-shell">
        <header className="topline">
          <div className="brand">
            <span className="brand-mark">✳</span>
            <span>THỬ THÁCH <b>LIÊM CHÍNH</b></span>
          </div>
          <span className="edition">ĐẶT LẠI MẬT KHẨU</span>
        </header>
        <section className="admin-screen">
          <div className="eyebrow"><span className="eyebrow-dot" /> TÀI KHOẢN ADMIN</div>
          <h1>Mật khẩu<br /><em>mới.</em></h1>
          {adminSession.loading ? (
            <p className="admin-description" role="status">Đang xác minh link...</p>
          ) : !adminSession.user ? (
            <>
              <p className="leaderboard-error" role="alert">
                {adminSession.error || "Link không hợp lệ hoặc đã hết hạn. Hãy yêu cầu link mới từ trang admin."}
              </p>
              <a className="primary-button" href="/admin">QUAY LẠI ĐĂNG NHẬP</a>
            </>
          ) : passwordResetComplete ? (
            <>
              <p className="admin-description" role="status">Đổi mật khẩu thành công.</p>
              <a className="primary-button" href="/admin">ĐĂNG NHẬP ADMIN</a>
            </>
          ) : (
            <form className="admin-login" onSubmit={handlePasswordReset}>
              <p className="admin-description">Nhập mật khẩu mới cho tài khoản admin.</p>
              <div className="solo-name-field">
                <label htmlFor="new-admin-password">MẬT KHẨU MỚI</label>
                <input
                  autoComplete="new-password"
                  id="new-admin-password"
                  minLength={8}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  type="password"
                  value={newPassword}
                />
              </div>
              <div className="solo-name-field">
                <label htmlFor="confirm-admin-password">NHẬP LẠI MẬT KHẨU</label>
                <input
                  autoComplete="new-password"
                  id="confirm-admin-password"
                  minLength={8}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  required
                  type="password"
                  value={confirmNewPassword}
                />
              </div>
              {passwordResetError && <p className="leaderboard-error" role="alert">{passwordResetError}</p>}
              <button className="primary-button admin-finish-button" disabled={isUpdatingPassword} type="submit">
                {isUpdatingPassword ? "ĐANG CẬP NHẬT..." : "LƯU MẬT KHẨU MỚI"}
              </button>
            </form>
          )}
        </section>
        <footer className="page-footer"><span>THỬ THÁCH LIÊM CHÍNH</span><span>ĐẶT LẠI MẬT KHẨU <b>✳</b></span></footer>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topline">
        <div className="brand">
          <span className="brand-mark">✳</span>
          <span>THỬ THÁCH <b>LIÊM CHÍNH</b></span>
        </div>
        <span className="edition">CHƠI CÁ NHÂN <i /> NHÓM 15</span>
      </header>

      {screen === "question" && (
        <section className="question-screen">
          <div className="eyebrow"><span className="eyebrow-dot" /> THỬ THÁCH CÁ NHÂN</div>
          <h1>Thử thách liêm chính,<br /><em>bản lĩnh của bạn.</em></h1>
          <p className="lead">Trả lời câu hỏi mở màn, rồi tự mình hoàn thành bức ghép {TILE_COUNT} mảnh.</p>

          <div className="solo-name-field">
            <label htmlFor="player-name">TÊN NGƯỜI CHƠI</label>
            <input
              autoComplete="name"
              id="player-name"
              maxLength={40}
              onChange={(event) => setPlayerName(event.target.value)}
              placeholder="Nhập tên của bạn"
              value={playerName}
            />
          </div>

          <article className="question-card">
            <div className="question-number">CÂU HỎI MỞ MÀN <span>01 / 01</span></div>
            <h2>Câu nói “Lò đã nóng lên rồi thì củi tươi vào cũng phải cháy” gắn với ai?</h2>
            <div className="answer-list">
              {questionOptions.map((option) => (
                <button
                  className={`answer-option ${answerFeedback.startsWith("Đúng") && option.correct ? "answer-correct" : ""}`}
                  key={option.label}
                  onClick={() => selectAnswer(option)}
                >
                  <span>{option.label}</span>{option.text}<b>↗</b>
                </button>
              ))}
            </div>
            {answerFeedback && (
              <div className={`answer-feedback ${answerFeedback.startsWith("Đúng") ? "is-correct" : ""}`} role="status">
                <p>{answerFeedback}</p>
                {answerFeedback.startsWith("Đúng") && (
                  <div className="unlock-panel">
                    <div className="unlock-copy">
                      <span className="unlock-kicker">TƯ LIỆU GỢI Ý ĐÃ MỞ</span>
                      <strong>“Lò lửa, củi tươi” và thực trạng “Nóng trên, lạnh dưới”</strong>
                      <a href={sourceArticle} target="_blank" rel="noreferrer">Đọc bài viết VTV · mở trong tab mới ↗</a>
                    </div>
                    <PuzzleImage className="unlock-image" />
                    <button className="primary-button unlock-button" onClick={startPuzzle}>BẮT ĐẦU XẾP HÌNH <span>→</span></button>
                  </div>
                )}
              </div>
            )}
          </article>
          <p className="source-note">Câu hỏi dựa trên nội dung bài viết VTV được dẫn làm tư liệu cho hoạt động.</p>
        </section>
      )}

      {screen === "puzzle" && (
        <section className="puzzle-screen">
          <div className="puzzle-heading">
            <div>
              <div className="eyebrow"><span className="eyebrow-dot" /> THỬ THÁCH CỦA {playerName.trim().toLocaleUpperCase("vi-VN")}</div>
              <h1>Tự mình<br /><em>hoàn thành bức ghép.</em></h1>
              <a className="source-link" href={sourceArticle} target="_blank" rel="noreferrer">↗ Tư liệu gợi ý: bài viết trên VTV</a>
            </div>
            <div className="puzzle-metrics">
              <div className="progress-seal"><strong>{placedCount}<small>/{TILE_COUNT}</small></strong><span>MẢNH GHÉP</span></div>
              <div className="timer-seal"><strong>{formatTime(elapsedSeconds)}</strong><span>THỜI GIAN</span></div>
            </div>
          </div>

          <div className="puzzle-layout">
            <div className="board-column">
              <div className="section-label">BỨC TRANH CỦA BẠN <span>{placedCount === TILE_COUNT ? "HOÀN THÀNH" : `${TILE_COUNT} MẢNH`}</span></div>
              <div className="puzzle-board" aria-label={`Bàn ghép hình ${TILE_COUNT} mảnh`}>
                {placed.map((piece, slot) => (
                  <button
                    aria-label={piece === null ? `Vị trí ghép ${slot + 1}` : `Mảnh ghép đã đặt ${slot + 1}`}
                    className={`puzzle-slot ${piece !== null ? "slot-filled" : ""} ${selectedPiece !== null || drag !== null ? "slot-ready" : ""} ${dragOverSlot === slot ? "slot-over" : ""}`}
                    data-puzzle-slot={slot}
                    key={slot}
                    onClick={() => placePiece(selectedPiece, slot)}
                    style={piece === null ? undefined : tileStyle(piece)}
                  >
                    {piece === null && <span>{String(slot + 1).padStart(2, "0")}</span>}
                  </button>
                ))}
              </div>
              <div className="board-caption"><span>✳</span> Kéo mảnh vào ô tương ứng, hoặc chạm để chọn.</div>
            </div>

            <div className="pieces-column">
              <div className="section-label">MẢNH GHÉP CỦA BẠN <span>{TILE_COUNT - placedCount} CÒN LẠI</span></div>
              <div className="pieces-tray" aria-label="Các mảnh ghép">
                {pieceOrder.map((piece) => (
                  <button
                    aria-label={`Chọn mảnh ghép ${piece + 1}`}
                    aria-pressed={selectedPiece === piece}
                    className={`puzzle-piece ${placed.includes(piece) ? "piece-used" : ""} ${selectedPiece === piece ? "piece-selected" : ""}`}
                    key={piece}
                    draggable={false}
                    onClick={(event) => {
                      if (event.detail === 0) selectPiece(piece);
                    }}
                    onPointerCancel={cancelDrag}
                    onPointerDown={(event) => handlePointerDown(event, piece)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    style={tileStyle(piece)}
                  />
                ))}
              </div>
              {drag?.moved && (
                <div
                  aria-hidden="true"
                  className="drag-preview"
                  style={{
                    ...tileStyle(drag.tile),
                    height: drag.height,
                    left: drag.x,
                    top: drag.y,
                    transform: `translate(${-drag.offsetX}px, ${-drag.offsetY}px) scale(1.06)`,
                    width: drag.width,
                  }}
                />
              )}
              <button className="hint-toggle" onClick={() => setShowHint((visible) => !visible)}>
                {showHint ? "ẨN ẢNH GỢI Ý" : "XEM ẢNH GỢI Ý"} <span>{showHint ? "−" : "+"}</span>
              </button>
              {showHint && <PuzzleImage className="reference-image" />}
              {placementFeedback && (
                <p className={`placement-feedback ${placementFeedbackKind}`} role="status">
                  {placementFeedback}
                </p>
              )}
            </div>
          </div>

          {completed && (
            <div className="completion-overlay">
              <div className="completion-notice" role="status" aria-live="polite">
                <span className="completion-spark">✳</span>
                <strong>HOÀN THÀNH BỨC TRANH!</strong>
                <p>{playerName.trim()}, bạn đã xếp đủ {TILE_COUNT} mảnh trong {formatTime(elapsedSeconds)}.</p>
                <button className="primary-button" disabled={isSavingResult} onClick={showResult}>
                  {isSavingResult ? "ĐANG LƯU KẾT QUẢ..." : <>XEM KẾT QUẢ <span>→</span></>}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {screen === "result" && (
        <section className="result-screen">
          <div className="eyebrow"><span className="eyebrow-dot" /> THỬ THÁCH ĐÃ HOÀN THÀNH</div>
          <h1>Bạn đã hoàn thành<br /><em>ghép ảnh.</em></h1>
          <div className="finished-art"><PuzzleImage className="finished-image" /><span>✳</span></div>
          <p className="result-message">
            Chúc mừng <strong>{playerName.trim()}</strong>! Bạn đã hoàn thành {TILE_COUNT} mảnh trong <strong>{formatTime(elapsedSeconds)}</strong>.
          </p>
          {scoreSubmissionError && <p className="leaderboard-error" role="alert">{scoreSubmissionError}</p>}
          <p className="result-caption">“Tạo ra được xu thế, được phong trào mới là cơ bản.”</p>
          <a className="source-link result-source" href={sourceArticle} target="_blank" rel="noreferrer">Đọc lại tư liệu VTV ↗</a>
          <button className="primary-button replay-button" onClick={replay}>CHƠI LẠI <span>↻</span></button>
        </section>
      )}

      <footer className="page-footer"><span>THỬ THÁCH LIÊM CHÍNH</span><span>MỖI NGƯỜI MỘT LỰA CHỌN <b>✳</b></span></footer>
    </main>
  );
}
