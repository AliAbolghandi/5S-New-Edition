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

        function login() {
            let user = document.getElementById("phone").value.trim();
            let pass = document.getElementById("pass").value.trim();
            let status = document.getElementById("status");
            let loading = document.getElementById("loading");

            // اعتبارسنجی شماره موبایل ایران
            let regex = /^09[0-9]{9}$/;

            if (!regex.test(user)) {
                status.innerText = "⚠️ لطفا یک شماره موبایل معتبر وارد کنید (مثل 09160000000)";
                status.style.color = "var(--danger)";
                status.style.backgroundColor = "#ffebee";
                return;
            }

            if (!pass) {
                status.innerText = "⚠️ لطفا رمز عبور را وارد کنید";
                status.style.color = "var(--danger)";
                status.style.backgroundColor = "#ffebee";
                return;
            }

            // نمایش لودینگ
            loading.style.display = "flex";
            status.innerText = "";
            status.style.backgroundColor = "transparent";

            fetch("https://script.google.com/macros/s/AKfycbzUtV1kT0n9UIgfwauDrcoiE8HSvEZ5txLePnGm7W9NNI6zUpRganWL2nxupesH-jBS/exec", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: "tbxPhone_login=" + encodeURIComponent(user) +
                    "&tbxPass_login=" + encodeURIComponent(pass) +
                    "&action=login"
            })
                .then(res => res.json())
                .then(result => {
                    loading.style.display = "none";

                    if (result.result === "success") {
                        status.innerText = "ورود موفقیت‌آمیز! در حال انتقال...";
                        status.style.color = "var(--success)";
                        status.style.backgroundColor = "#e8f5e9";

                        localStorage.setItem("name", result.name);
                        localStorage.setItem("family", result.family);
                        localStorage.setItem("phone", result.phone);
                        localStorage.setItem("access", result.access);
                        

                        setTimeout(function () {
                            window.location.href = "5s_question.html";
                        }, 500);
                    } else {
                        status.innerText = "❌ " + result.message;
                        status.style.color = "var(--danger)";
                        status.style.backgroundColor = "#ffebee";
                    }
                })
                .catch(err => {
                    loading.style.display = "none";
                    status.innerText = "❌ خطا در اتصال به سرور";
                    status.style.color = "var(--danger)";
                    status.style.backgroundColor = "#ffebee";
                });
        }

        function showModal() {
            document.getElementById("modal").style.display = "flex";
        }

        function closeModal() {
            document.getElementById("modal").style.display = "none";
        }

