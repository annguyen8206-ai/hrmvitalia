document.addEventListener("DOMContentLoaded", () => {
  const codeInput = document.getElementById("employeeCode");
  const passwordInput = document.getElementById("password");
  const loginBtn = document.getElementById("loginBtn");
  const loginPanel = document.getElementById("loginPanel");
  const attendancePanel = document.getElementById("attendancePanel");
  const checkinBtn = document.getElementById("checkinBtn");
  const checkoutBtn = document.getElementById("checkoutBtn");
  const statusMsg = document.getElementById("statusMessage");
  const selfieModal = document.getElementById("selfieModal");
  const selfieVideo = document.getElementById("selfieVideo");
  const selfieCanvas = document.getElementById("selfieCanvas");
  const captureSelfieBtn = document.getElementById("captureSelfieBtn");
  const cancelSelfieBtn = document.getElementById("cancelSelfieBtn");
  const isLocalhost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
  const usePhpApi = !isLocalhost;
  let activeSelfieStream = null;
  const dailyAttendanceMessages = {
    1: { in: "Hồ sơ làm lại cuộc đời đã được duyệt! Khởi đầu tháng mới bùng nổ nhé!", out: "Một ngày khởi đầu hoàn hảo! Về nhà tự thưởng một bữa thật ngon thôi!" },
    2: { in: "Năng lượng chiến đấu đạt 100%! Hôm nay ai làm khó được bạn?", out: "Hạ cánh an toàn. Máy chạy bằng cơm tạm thời ngắt điện nghỉ ngơi!" },
    3: { in: "Sếp đã nhìn thấy sự xuất hiện rực rỡ của bạn. +1 điểm thanh lịch!", out: "Hệ thống ghi nhận bạn đã hoàn thành nghĩa vụ ngày hôm nay. Đi về phối hợp!" },
    4: { in: "Hệ thống ghi nhận một bước tiến lớn trên con đường trở thành đại gia!", out: "Tài khoản kinh nghiệm +1, khoảng cách đến sự giàu sang rút ngắn thêm một chút!" },
    5: { in: "Thần thái ngút ngàn! Hôm nay trông bạn tràn đầy năng lượng tích cực.", out: "Bạn đã hoàn thành xuất sắc nhiệm vụ cứu thế giới hôm nay. Về nghỉ thôi!" },
    6: { in: "Đam mê cống hiến đã được kích hoạt thành công. Chúc ngày mới vui vẻ!", out: "Hết giờ đam mê! Trả bạn về với cuộc sống tự do tự tại bên gia đình." },
    7: { in: "Chào mừng chiến binh thép vượt nắng vượt mưa đến văn phòng đúng giờ!", out: "Hệ thống mở cửa. Bạn đã được trả tự do, đi đường cẩn thận và an toàn nhé!" },
    8: { in: "Cập nhật nết làm việc tuần mới thành công. Hãy luôn giữ nụ cười trên môi!", out: "Hết nết thật rồi! Hệ thống tự động tắt chế độ thảo mai, về nghỉ ngơi thôi!" },
    9: { in: "Nụ cười của Sếp phụ thuộc hoàn toàn vào năng lượng tích cực hôm nay của bạn!", out: "Nhiệm vụ làm mọi người vui tạm khép lại. Giờ là lúc làm bản thân vui!" },
    10: { in: "Năng lượng hệ thống đạt 50%. Khuyến khích nạp thêm một ly trà sữa sữa tươi trân châu đường đen.", out: "Pin yếu! Thiết bị chuẩn bị sập nguồn, vui lòng di chuyển nhanh về phía giường ngủ." },
    11: { in: "Thủ tục hóa thân thành chú ong chăm chỉ hoàn tất. Chúc bạn một ngày bay lượn vui vẻ!", out: "Đã tháo cương! Ong chăm chỉ được trả về với tổ, bay lẹ lên nào!" },
    12: { in: "Đã định vị được thân xác của bạn tại văn phòng. Tâm hồn ở đâu xin mời quay về!", out: "Thân xác và tâm hồn đã được hợp nhất tại cửa ra vào. Chúc bạn buổi tối vui vẻ!" },
    13: { in: "Mục tiêu ngày mới đã sẵn sàng. Thắt dây an toàn và tiến lên nào!", out: "Cán vạch đích thành công! Bạn xứng đáng có một buổi tối thư giãn không lo nghĩ." },
    14: { in: "Một nửa chặng đường của tháng đã qua. Cố lên người hùng đồng hành!", out: "Hết hiệp 1 của tháng! Tỷ số hiện tại: Bạn thắng áp đảo mệt mỏi. Về dưỡng sức mai đá tiếp." },
    15: { in: "Hệ thống phát hiện ví của bạn cần được hồi máu. Đi làm để tích lũy nào!", out: "Ghi nhận giờ về. Thực đơn tối nay gợi ý: Cơm nhà mẹ nấu ngon canh ngọt." },
    16: { in: "Nghị lực của bạn thật đáng khâm phục. Hệ thống thả tim tiếp sức cho bạn!", out: "Nghị lực tạm thời đóng băng. Hãy đi ngủ sớm để tái tạo lại năng lượng nhé." },
    17: { in: "Đã bật chế độ tiết kiệm năng lượng. Tập trung chuyên môn, hạn chế tiêu hao calo.", out: "Tắt nguồn hoàn toàn. Mọi liên hệ sau giờ này sẽ bị tính phí bằng một nụ cười!" },
    18: { in: "Đam mê ăn uống dẫn lối bạn đến công ty. Chúc bạn có một ngày làm việc ngon miệng!", out: "Đã ghi nhận giờ về. Mau về nấu cơm nhà để bảo toàn số dư tài khoản đến cuối tháng!" },
    19: { in: "Mục tiêu hôm nay: Làm hết sức, chơi hết mình, rinh nghìn niềm vui!", out: "Rút quân ngoạn mục! Bạn đã an toàn rời khỏi văn phòng, thẳng tiến về nhà." },
    20: { in: "Ý chí sinh tồn ngày thứ 20 cực kỳ kiên cường. Cố lên, sắp thấy bờ rồi bạn ơi!", out: "Chúc mừng bạn đã sống sót qua ngày 20. Một ngày kiên trì vĩ đại!" },
    21: { in: "Hệ thống ghi nhận sự bền bỉ của bạn. Không có khó khăn nào quật ngã được bạn lúc này!", out: "Đã tạm dừng chế độ làm việc. Giờ là lúc buông xõa ở nhà. Tạm biệt!" },
    22: { in: "Vì một cuộc sống ấm no, bạn đã có mặt đúng giờ. Hoan hô tinh thần này!", out: "Ngày làm việc khép lại trọn vẹn. Cơm ngon canh ngọt đang chờ bạn ở nhà, về thôi!" },
    23: { in: "Đồng hồ đếm ngược ngày phát lương đã kích hoạt. Còn vài ngày nữa thôi, cố lên!", out: "Bước gần hơn đến vinh quang thêm một bước. Về đếm lịch tiếp nào!" },
    24: { in: "Kiểm tra thính giác: Bạn có nghe thấy tiếng Ting Ting vang vọng trong tâm thức chưa?", out: "Vẫn chưa có Ting Ting thực tế. Về ngủ một giấc thật ngon, mai kiểm tra lại." },
    25: { in: "Ánh sáng cuối đường hầm đã xuất hiện. Đi làm với tâm thế người sắp giàu!", out: "Hãy giữ một cái đầu lạnh để chuẩn bị lên kế hoạch ăn sang vào vài ngày tới!" },
    26: { in: "Hệ thống đang tiếp oxy khẩn cấp bằng niềm tin mãnh liệt vào ngày nhận lương!", out: "Năng lượng cạn kiệt, nhưng bạn đã hoàn thành ngày làm việc xuất sắc. Về dưỡng khí!" },
    27: { in: "Hào quang của Sếp hôm nay sáng chói lạ thường. Chắc chắn là điềm báo may mắn!", out: "Ví dù đang mỏng nhưng lòng vẫn vui vì ngày mai lại gần ngày 30 thêm một chút." },
    28: { in: "Trận chiến cuối cùng của tháng sắp ngã ngũ. Đánh nhanh thắng nhanh nào!", out: "Thu dọn hành trang thành công. Bạn đã chiến đấu bền bỉ như một vị thần!" },
    29: { in: "Không khí giàu sang đang bao trùm khắp văn phòng. Chuẩn bị tinh thần đón lộc chưa?", out: "Lên đồ sẵn đi là vừa! Mai là ngày chúng ta đứng trên đỉnh vinh quang rồi!" },
    30: { in: "💸 TING TING! Ngày phán xét đã đến! Bạn đã được giải cứu thành công!", out: "🔓 QUY TRÌNH TIÊU TIỀN KÍCH HOẠT! Đi xõa thôi, bạn đã vất vả cả tháng trời rồi!" },
    31: { in: "Bất ngờ chưa? Tháng này có ngày 31. Làm nốt hôm nay mai giàu thật nhé!", out: "Hết tháng thiệt rồi, không cú lừa nào nữa đâu. Về nhà tận hưởng thành quả thôi!" },
  };

  function isIOSDevice() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function apiEndpoint(path) {
    if (usePhpApi && path.startsWith("/api/")) return `/hrm${path.slice(4)}`;
    return path;
  }

  function phpFallbackEndpoint(path) {
    if (path.startsWith("/api/")) return `/api/index.php?path=${encodeURIComponent(path.slice(4))}`;
    return path;
  }

  async function fetchTextWithFallback(path, options = {}) {
    let response = await fetch(apiEndpoint(path), options);
    let text = await response.text();
    const looksLikeHtml = text.trim().startsWith("<");
    if (usePhpApi && path.startsWith("/api/") && (!text.trim() || (!response.ok && looksLikeHtml))) {
      response = await fetch(phpFallbackEndpoint(path), options);
      text = await response.text();
    }
    return { response, text };
  }

  function parseJsonResponse(response, text) {
    if (!text.trim()) {
      throw new Error(`API không trả dữ liệu JSON (HTTP ${response.status}).`);
    }
    try {
      return JSON.parse(text);
    } catch {
      const preview = text.replace(/\s+/g, " ").trim().slice(0, 160);
      throw new Error(`API trả về không phải JSON (HTTP ${response.status}): ${preview}`);
    }
  }

  // Lấy hoặc tạo UUID duy nhất cho thiết bị (không gắn với tài khoản nào)
  function getDeviceUUID() {
    const key = "vitaliaDeviceUUID";
    let value = localStorage.getItem(key);
    if (!value) {
      value = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(key, value);
    }
    return value;
  }

  // Lấy fingerprint riêng cho từng tài khoản trên thiết bị này.
  // Key = "vitaliaFP_<userCode>" → mỗi user trên cùng 1 máy có FP khác nhau.
  // Chú ý: KHÔNG dùng navigator.userAgent hay screen dimensions vì chúng thay đổi
  // khi cập nhật OS/trình duyệt → gây lỗi "Thiết bị không khớp" hàng loạt.
  // Fingerprint chỉ dựa vào deviceUUID (lưu localStorage, ổn định) + userCode.
  function getDeviceFingerprint(userCode) {
    const deviceUUID = getDeviceUUID();
    if (userCode) {
      const userKey = "vitaliaFP_" + userCode;
      let value = localStorage.getItem(userKey);
      // Nếu fingerprint cũ dùng userAgent (bắt đầu bằng FP- nhưng dài hơn UUID),
      // xóa đi và tạo lại fingerprint ổn định.
      if (value && value.startsWith("FP-")) {
        // Kiểm tra xem fingerprint cũ có chứa userAgent không
        // bằng cách thử tạo lại fingerprint ổn định và so sánh
        const stableEntropy = [deviceUUID, userCode].join("|");
        const stableFP = "FP2-" + btoa(unescape(encodeURIComponent(stableEntropy))).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
        // Nếu fingerprint cũ không phải dạng FP2- (tức là dạng cũ có userAgent), migrate
        if (!value.startsWith("FP2-")) {
          value = stableFP;
          localStorage.setItem(userKey, value);
        }
      }
      if (!value) {
        const stableEntropy = [deviceUUID, userCode].join("|");
        value = "FP2-" + btoa(unescape(encodeURIComponent(stableEntropy))).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
        localStorage.setItem(userKey, value);
      }
      return value;
    }
    // Chưa login: trả về UUID thiết bị tạm thời (sẽ không dùng để đăng ký)
    return deviceUUID;
  }

  // fingerprint sẽ được cập nhật sau khi login thành công (xem hàm login)
  // Nếu đã có session sẵn (reload trang), khôi phục fingerprint theo user hiện tại
  let fingerprint = (() => {
    try {
      const user = JSON.parse(localStorage.getItem("hrmUser") || "null");
      if (user?.code) return getDeviceFingerprint(user.code);
    } catch {}
    return getDeviceFingerprint(null);
  })();

  function session() {
    try {
      const token = localStorage.getItem("hrmToken");
      const user = JSON.parse(localStorage.getItem("hrmUser") || "null");
      if (token) return { token, user };
      return JSON.parse(localStorage.getItem("vitaliaWifiSession") || "null");
    } catch {
      return null;
    }
  }

  function setSession(data) {
    localStorage.setItem("vitaliaWifiSession", JSON.stringify(data));
    localStorage.setItem("hrmToken", data.token);
    localStorage.setItem("hrmUser", JSON.stringify(data.user));
  }

  function showStatus(message, type = "success") {
    statusMsg.textContent = message;
    statusMsg.className = `status-message ${type}`;
    statusMsg.hidden = false;
  }

  function setLoading(button, loading) {
    button.disabled = loading;
    button.dataset.loading = loading ? "true" : "false";
  }

  function localDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatServerDateTime(value) {
    const date = value ? new Date(value) : new Date();
    return date.toLocaleString("vi-VN", {
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function shortDeviceId(value) {
    return value ? `${String(value).slice(0, 10)}...` : "";
  }

  function actionLabel(action) {
    return action === "checkin" ? "Nhập vai" : "Xả vai";
  }

  function dailyAttendanceMessage(action, serverTime) {
    const date = serverTime ? new Date(serverTime) : new Date();
    const day = Number.isNaN(date.getTime()) ? new Date().getDate() : date.getDate();
    const message = dailyAttendanceMessages[day] || dailyAttendanceMessages[31];
    return action === "checkin" ? message.in : message.out;
  }

  async function fetchClientInfo(token) {
    try {
      const { response, text } = await fetchTextWithFallback("/api/client-info", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = parseJsonResponse(response, text);
      if (!response.ok) throw new Error("client-info unavailable");
      return data;
    } catch {
      return { serverTime: new Date().toISOString(), clientIp: "server ghi nhận" };
    }
  }

  function stopSelfieStream() {
    if (activeSelfieStream) {
      activeSelfieStream.getTracks().forEach((track) => track.stop());
      activeSelfieStream = null;
    }
    if (selfieVideo) selfieVideo.srcObject = null;
    if (selfieVideo) selfieVideo.hidden = false;
    if (captureSelfieBtn) {
      captureSelfieBtn.textContent = "Chụp ảnh";
      captureSelfieBtn.onclick = null;
    }
    if (selfieModal) selfieModal.hidden = true;
  }

  function cameraConstraints() {
    if (isIOSDevice()) {
      return {
        video: {
          facingMode: "user",
          width: { ideal: 480 },
          height: { ideal: 640 },
          frameRate: { ideal: 15, max: 24 },
        },
        audio: false,
      };
    }
    return {
      video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 }, frameRate: { ideal: 20, max: 30 } },
      audio: false,
    };
  }

  function drawWatermark(ctx, width, height, lines) {
    const padding = Math.max(18, Math.round(width * 0.035));
    const fontSize = Math.max(18, Math.round(width * 0.035));
    const lineHeight = Math.round(fontSize * 1.35);
    const boxHeight = padding * 2 + lines.length * lineHeight;
    ctx.save();
    ctx.fillStyle = "rgba(3, 7, 18, 0.72)";
    ctx.fillRect(0, height - boxHeight, width, boxHeight);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${fontSize}px Arial, sans-serif`;
    lines.forEach((line, index) => {
      ctx.fillText(line, padding, height - boxHeight + padding + lineHeight * (index + 0.78));
    });
    ctx.restore();
  }

  function selfieWatermarkLines(action, current, clientInfo) {
    const user = current.user || {};
    return [
      `${user.code || ""} - ${user.fullName || "Nhân viên"}`,
      `${actionLabel(action)}: ${formatServerDateTime(clientInfo.serverTime)}`,
      `IP: ${clientInfo.clientIp || "server ghi nhận"}`,
      `Thiết bị: ${shortDeviceId(fingerprint)}`,
    ];
  }

  function imageToWatermarkedDataUrl(image, action, current, clientInfo, options = {}) {
    const sourceWidth = image.videoWidth || image.naturalWidth || 720;
    const sourceHeight = image.videoHeight || image.naturalHeight || 960;
    const targetWidth = isIOSDevice() ? 480 : 640;
    const targetHeight = Math.round(targetWidth * sourceHeight / sourceWidth);
    selfieCanvas.width = targetWidth;
    selfieCanvas.height = targetHeight;
    const ctx = selfieCanvas.getContext("2d");
    if (options.mirror) {
      ctx.save();
      ctx.translate(targetWidth, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
      ctx.restore();
    } else {
      ctx.drawImage(image, 0, 0, targetWidth, targetHeight);
    }
    drawWatermark(ctx, targetWidth, targetHeight, selfieWatermarkLines(action, current, clientInfo));
    return selfieCanvas.toDataURL("image/jpeg", 0.68);
  }

  async function captureSelfie(action, current, clientInfo) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Trình duyệt hiện tại không hỗ trợ camera chấm công. Vui lòng mở bằng Chrome hoặc Safari.");
    }
    selfieVideo.setAttribute("playsinline", "");
    selfieVideo.setAttribute("webkit-playsinline", "");
    selfieVideo.hidden = false;
    captureSelfieBtn.textContent = "Chụp ảnh";
    captureSelfieBtn.onclick = null;
    try {
      activeSelfieStream = await navigator.mediaDevices.getUserMedia(cameraConstraints());
    } catch {
      throw new Error("Không mở được camera. Vui lòng cấp quyền camera hoặc mở bằng Chrome/Safari.");
    }
    selfieVideo.srcObject = activeSelfieStream;
    selfieModal.hidden = false;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    try {
      await selfieVideo.play();
    } catch {
      stopSelfieStream();
      throw new Error("Không phát được camera trên trình duyệt này. Vui lòng mở bằng Safari/Chrome chính thức.");
    }

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        captureSelfieBtn.removeEventListener("click", onCapture);
        cancelSelfieBtn.removeEventListener("click", onCancel);
        stopSelfieStream();
      };
      const onCancel = () => {
        cleanup();
        reject(new Error("Đã hủy chụp ảnh selfie."));
      };
      const onCapture = () => {
        const dataUrl = imageToWatermarkedDataUrl(selfieVideo, action, current, clientInfo, { mirror: true });
        cleanup();
        resolve(dataUrl);
      };
      captureSelfieBtn.addEventListener("click", onCapture, { once: true });
      cancelSelfieBtn.addEventListener("click", onCancel, { once: true });
    });
  }

  function renderSession() {
    const current = session();
    loginPanel.hidden = Boolean(current?.token);
    attendancePanel.hidden = !current?.token;
  }

  const firstPasswordBtn = document.getElementById("firstPasswordBtn");

  async function activateFirstPassword(code, password) {
    const { response, text } = await fetchTextWithFallback("/api/employees/first-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, password }),
    });
    const data = parseJsonResponse(response, text);
    if (!response.ok) throw new Error(data.error || "Không kích hoạt được tài khoản.");
    return data;
  }

  async function refreshFirstPasswordButton() {
    if (!firstPasswordBtn) return;
    const code = codeInput.value.trim();
    firstPasswordBtn.hidden = true;
    if (!code || !/^VIT\d{4,}$/i.test(code)) return;
    try {
      const { response, text } = await fetchTextWithFallback("/api/employees/activation-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = parseJsonResponse(response, text);
      firstPasswordBtn.hidden = !(response.ok && data.needsActivation);
    } catch (error) {
      firstPasswordBtn.hidden = true;
    }
  }

  let activationStatusTimer = null;
  codeInput?.addEventListener("input", () => {
    clearTimeout(activationStatusTimer);
    activationStatusTimer = setTimeout(refreshFirstPasswordButton, 350);
  });
  codeInput?.addEventListener("blur", refreshFirstPasswordButton);
  refreshFirstPasswordButton();

  async function login() {
    const code = codeInput.value.trim();
    const password = passwordInput.value;
    if (!code || !password) {
      showStatus("Vui lòng nhập mã nhân viên và mật khẩu.", "error");
      return;
    }
    setLoading(loginBtn, true);
    try {
      let data;
      try {
        const { response, text } = await fetchTextWithFallback("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, password }),
        });
        data = parseJsonResponse(response, text);
        if (!response.ok) {
          const error = new Error(data.error || "Không đăng nhập được.");
          error.status = response.status;
          throw error;
        }
      } catch (loginError) {
        if (!code || !password || loginError.status !== 401) throw loginError;
        await activateFirstPassword(code, password);
        if (firstPasswordBtn) firstPasswordBtn.hidden = true;
        const { response, text } = await fetchTextWithFallback("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, password }),
        });
        data = parseJsonResponse(response, text);
        if (!response.ok) throw new Error(data.error || "Không đăng nhập được.");
      }
      setSession({ token: data.token, user: data.user });
      // Cập nhật fingerprint theo mã nhân viên vừa đăng nhập
      // → mỗi tài khoản trên cùng 1 thiết bị sẽ có fingerprint riêng biệt
      if (data.user?.code) {
        fingerprint = getDeviceFingerprint(data.user.code);
      }
      statusMsg.hidden = true;
      renderSession();
    } catch (error) {
      stopSelfieStream();
      showStatus(error.message, "error");
    } finally {
      setLoading(loginBtn, false);
    }
  }

  async function doAttendance(action) {
    const current = session();
    if (!current?.token) {
      showStatus("Phiên đăng nhập đã hết hạn.", "error");
      renderSession();
      return;
    }
    const button = action === "checkin" ? checkinBtn : checkoutBtn;
    setLoading(button, true);
    try {
      const now = new Date();
      const payload = {
        source: "wifi_portal",
        mode: "Chấm công Wifi",
        action,
        date: localDateString(now),
        fingerprint,
        deviceId: fingerprint,
        testMode: isLocalhost,
      };
      if (action === "checkin") payload.checkIn = now.toTimeString().slice(0, 5);
      if (action === "checkout") payload.checkOut = now.toTimeString().slice(0, 5);

      const { response: preflightRes, text: preflightText } = await fetchTextWithFallback("/api/attendance/preflight", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${current.token}`,
        },
        body: JSON.stringify(payload),
      });
      const preflight = parseJsonResponse(preflightRes, preflightText);
      if (!preflightRes.ok) throw new Error(preflight.error || "Không đủ điều kiện chấm công.");

      const clientInfo = {
        serverTime: preflight.serverTime || new Date().toISOString(),
        clientIp: preflight.clientIp || "server ghi nhận",
      };
      const selfieDataUrl = await captureSelfie(action, current, clientInfo);
      payload.selfieDataUrl = selfieDataUrl;
      payload.selfieServerTime = clientInfo.serverTime;
      payload.selfieClientIp = clientInfo.clientIp;

      const { response: res, text: attendanceText } = await fetchTextWithFallback("/api/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${current.token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = parseJsonResponse(res, attendanceText);
      if (!res.ok) throw new Error(data.error || "Không thể chấm công.");
      showStatus(`${actionLabel(action)} thành công lúc ${data.time}. ${dailyAttendanceMessage(action, clientInfo.serverTime)}`, "success");
    } catch (error) {
      showStatus(error.message, "error");
    } finally {
      setLoading(button, false);
    }
  }

  loginBtn.addEventListener("click", login);
  passwordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") login();
  });
  checkinBtn.addEventListener("click", () => doAttendance("checkin"));
  checkoutBtn.addEventListener("click", () => doAttendance("checkout"));

  renderSession();
});
