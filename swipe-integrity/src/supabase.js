import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabaseBaseUrl = supabaseUrl?.replace(/\/rest\/v1\/?$/, "");
const supabase = supabaseBaseUrl && supabaseKey ? createClient(supabaseBaseUrl, supabaseKey) : null;
const setupMessage = "Bảng xếp hạng online chưa được cấu hình. Hãy làm theo hướng dẫn Supabase trong README.";

async function findAdmin(userId) {
  const { data, error } = await supabase
    .from("leaderboard_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("Supabase không kiểm tra được quyền admin.", error);
    return { isAdmin: false, error: "Không kiểm tra được quyền admin. Hãy chạy SQL cập nhật trong README." };
  }

  return { isAdmin: Boolean(data), error: "" };
}

export async function getAdminSession() {
  if (!supabase) return { user: null, error: setupMessage };

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    console.error("Không thể đọc phiên đăng nhập admin.", error);
    return { user: null, error: "Không đọc được trạng thái đăng nhập admin." };
  }
  if (!data.session) return { user: null, error: "" };

  const adminCheck = await findAdmin(data.session.user.id);
  if (!adminCheck.isAdmin) {
    await supabase.auth.signOut();
    return { user: null, error: adminCheck.error || "Tài khoản này chưa được cấp quyền admin." };
  }

  return { user: data.session.user, error: "" };
}

export async function signInAdmin(email, password) {
  if (!supabase) return { user: null, error: setupMessage };

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Supabase từ chối đăng nhập admin.", error);
    return { user: null, error: "Email hoặc mật khẩu không đúng." };
  }

  const adminCheck = await findAdmin(data.user.id);
  if (!adminCheck.isAdmin) {
    await supabase.auth.signOut();
    return { user: null, error: adminCheck.error || "Tài khoản này chưa được cấp quyền admin." };
  }

  return { user: data.user, error: "" };
}

export async function requestAdminPasswordReset(email, redirectTo) {
  if (!supabase) return { error: setupMessage };

  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    console.error("Supabase không gửi được email đặt lại mật khẩu.", error);
    const message = error.message.toLowerCase();
    if (message.includes("redirect") || message.includes("allowlist") || message.includes("allow list")) {
      return { error: "Supabase chưa cho phép URL reset. Thêm URL http://localhost:5173/admin/reset-password vào Redirect URLs." };
    }
    if (error.status === 429 || message.includes("rate limit") || message.includes("security purposes")) {
      return { error: "Supabase đang giới hạn gửi email. Chờ một lúc rồi thử lại." };
    }
    return { error: `Supabase không gửi được email reset: ${error.message}` };
  }

  return { error: "" };
}

export async function updateAdminPassword(password) {
  if (!supabase) return { error: setupMessage };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("Supabase không cập nhật được mật khẩu admin.", error);
    return { error: "Không đổi được mật khẩu. Hãy kiểm tra mật khẩu mới và thử lại." };
  }

  return { error: "" };
}

export async function signOutAdmin() {
  if (!supabase) return { error: setupMessage };

  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Không thể đăng xuất admin.", error);
    return { error: "Không thể đăng xuất. Hãy tải lại trang." };
  }

  return { error: "" };
}

export async function fetchLeaderboard() {
  if (!supabase) return { entries: [], error: setupMessage };

  const { data, error } = await supabase
    .from("leaderboard_scores")
    .select("id, player_name, time_seconds, created_at")
    .order("time_seconds", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(3);

  if (error) {
    console.error("Supabase không tải được bảng xếp hạng.", error);
    return {
      entries: [],
      error: "Không tải được bảng xếp hạng online. Hãy kiểm tra cấu hình Supabase và chính sách truy cập.",
    };
  }

  return {
    entries: data.map((entry) => ({
      id: entry.id,
      name: entry.player_name,
      timeSeconds: entry.time_seconds,
      createdAt: entry.created_at,
    })),
    error: "",
  };
}

export async function submitLeaderboardScore(name, timeSeconds) {
  if (!supabase) return { error: setupMessage };

  const { error } = await supabase
    .from("leaderboard_scores")
    .insert({ player_name: name, time_seconds: timeSeconds });

  if (error) {
    console.error("Supabase không lưu được kết quả.", error);
    return {
      error: "Không lưu được kết quả online. Hãy kiểm tra bảng và chính sách truy cập trong Supabase.",
    };
  }

  return { error: "" };
}
