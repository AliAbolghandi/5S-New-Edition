// Fallback: keep authentication calls available if auth.js was not loaded by the browser.
if (!window.AuthClient) {
  const AUTH_API_BASE_URL = "http://127.0.0.1:3000";
  async function authRequest(path, options = {}) {
    const response = await fetch(AUTH_API_BASE_URL + path, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
    let result = {};
    try { result = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(result.message || "ارتباط با سرویس احراز هویت ناموفق بود.");
      error.status = response.status;
      throw error;
    }
    return result;
  }
  window.AuthClient = Object.freeze({
    login: (phoneNumber, password) => authRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phoneNumber, password })
    }),
    me: () => authRequest("/auth/me"),
    logout: () => authRequest("/auth/logout", { method: "POST" })
  });
}

function togglePassword() {
            const passwordInput = document.getElementById('pass');
            const toggleIcon = document.querySelector('.password-toggle');

            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                toggleIcon.classList.replace('fa-eye', 'fa-eye-slash');
            } else {
                passwordInput.type = 'password';
                toggleIcon.classList.replace('fa-eye-slash', 'fa-eye');
            }
        }

        async function login() {
 const user=document.getElementById("phone").value.trim(), pass=document.getElementById("pass").value;
 const status=document.getElementById("status"), loading=document.getElementById("loading");
 if(!/^09[0-9]{9}$/.test(user)){status.innerText="⚠️ لطفا یک شماره موبایل معتبر وارد کنید (مثل 09160000000)";status.style.color="var(--danger)";status.style.backgroundColor="#ffebee";return;}
 if(!pass||pass.length<8){status.innerText="⚠️ رمز عبور باید حداقل ۸ کاراکتر باشد.";status.style.color="var(--danger)";status.style.backgroundColor="#ffebee";return;}
 loading.style.display="flex";status.innerText="";status.style.backgroundColor="transparent";
 try{await window.AuthClient.login(user,pass);status.innerText="ورود موفقیت‌آمیز! در حال انتقال...";status.style.color="var(--success)";status.style.backgroundColor="#e8f5e9";window.location.href="5s_question.html";}
 catch(error){status.innerText="❌ "+(error.message||"خطا در اتصال به سرور");status.style.color="var(--danger)";status.style.backgroundColor="#ffebee";}
 finally{loading.style.display="none";document.getElementById("pass").value="";}
}

        function showModal() {
            document.getElementById("modal").style.display = "flex";
        }

        function closeModal() {
            document.getElementById("modal").style.display = "none";
        }

