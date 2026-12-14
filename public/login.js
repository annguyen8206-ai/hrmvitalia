const usePhpApi = false;

function normalizeCode(raw) {
  // Trim whitespace (mobile keyboards sometimes add spaces)
  let code = (raw || "").trim();
  // Mobile autocapitalize may produce "Vit0003" – normalize VIT... codes to uppercase
  if (/^vit\d/i.test(code)) {
    code = code.toUpperCase();
  }
  return code;
}

function apiEndpoint(path) {
  if (usePhpApi && path.startsWith("/api/")) return phpFallbackEndpoint(path);
  return path;
}

function phpFallbackEndpoint(path) {
  if (path.startsWith("/api/")) return `/api/index.php?path=${encodeURIComponent(path)}`;
  return path;
}

async function postJson(path, payload) {
  const options = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };

  let res = await fetch(apiEndpoint(path), options);
  let text = await res.text();

  const looksLikeHtml = text.trim().startsWith("<");
  if (usePhpApi && (!text.trim() || (!res.ok && looksLikeHtml))) {
    res = await fetch(phpFallbackEndpoint(path), options);
    text = await res.text();
  }

  if (!text.trim()) {
    throw new Error(`API không trả dữ liệu JSON (HTTP ${res.status}). Kiểm tra /api/index.php?path=/health.`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const preview = text.replace(/\s+/g, " ").trim().slice(0, 160);
    throw new Error(`API trả về không phải JSON (HTTP ${res.status}): ${preview}`);
  }

  return { res, data };
}

async function activateFirstPassword(code, password) {
  const { res, data } = await postJson("/api/employees/first-password", { code, password });
  if (!res.ok) throw new Error(data.error || "Không kích hoạt được tài khoản.");
  return data;
}

async function loginWithPassword(code, password) {
  const { res, data } = await postJson("/api/login", { code, password });
  if (!res.ok) {
    const error = new Error(data.error || "Lỗi đăng nhập");
    error.status = res.status;
    throw error;
  }
  return data;
}

async function refreshFirstPasswordButton() {
  let code = document.getElementById("code").value.trim();
  const btn = document.querySelector(".login-btn");
  const confirmGroup = document.getElementById("confirmPasswordGroup");
  const confirmInput = document.getElementById("confirmPassword");
  
  if (!code) {
    btn.textContent = "Đăng nhập";
    if(confirmGroup) confirmGroup.hidden = true;
    if(confirmInput) confirmInput.required = false;
    return;
  }

  // Chuẩn hóa mã nhân viên: loại bỏ khoảng trắng và xử lý viết hoa
  code = normalizeCode(code);
  // Cập nhật lại giá trị trong ô input để user thấy code đã được chuẩn hóa
  const codeInput = document.getElementById("code");
  if (codeInput && codeInput.value.trim() !== code) codeInput.value = code;

  try {
    const { res, data } = await postJson("/api/employees/activation-status", { code });
    if (res.ok && data.needsActivation) {
      btn.textContent = "Kích hoạt & Đăng nhập";
      if(confirmGroup) confirmGroup.hidden = false;
      if(confirmInput) confirmInput.required = true;
    } else {
      btn.textContent = "Đăng nhập";
      if(confirmGroup) confirmGroup.hidden = true;
      if(confirmInput) confirmInput.required = false;
    }
  } catch (error) {
    btn.textContent = "Đăng nhập";
    if(confirmGroup) confirmGroup.hidden = true;
    if(confirmInput) confirmInput.required = false;
  }
}

let activationStatusTimer = null;
document.getElementById("code")?.addEventListener("input", () => {
  clearTimeout(activationStatusTimer);
  activationStatusTimer = setTimeout(refreshFirstPasswordButton, 350);
});
document.getElementById("code")?.addEventListener("blur", refreshFirstPasswordButton);
refreshFirstPasswordButton();

document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  let code = normalizeCode(document.getElementById("code").value);

  const password = document.getElementById("password").value;
  const confirmInput = document.getElementById("confirmPassword");
  const errorMsg = document.getElementById("errorMsg");
  const btn = document.querySelector(".login-btn");
  const confirmGroup = document.getElementById("confirmPasswordGroup");
  const isActivating = confirmGroup && !confirmGroup.hidden;

  if (isActivating && password !== confirmInput.value) {
    errorMsg.textContent = "Mật khẩu nhập lại không khớp.";
    errorMsg.hidden = false;
    return;
  }

  btn.disabled = true;
  errorMsg.hidden = true;
  errorMsg.classList.remove("success-msg");

  try {
    let data;
    if (isActivating) {
      await activateFirstPassword(code, password);
      data = await loginWithPassword(code, password);
    } else {
      data = await loginWithPassword(code, password);
    }

    localStorage.setItem("hrmToken", data.token);
    localStorage.setItem("hrmUser", JSON.stringify(data.user));
    window.location.href = "/";
  } catch (error) {
    errorMsg.textContent = error.message;
    errorMsg.hidden = false;
  } finally {
    btn.disabled = false;
  }
});
