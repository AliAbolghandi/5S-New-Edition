function togglePassword() {
      const passwordInput = document.getElementById('tbxPass');
      const toggleIcon = document.querySelector('.password-toggle');

      if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.classList.replace('fa-eye', 'fa-eye-slash');
      } else {
        passwordInput.type = 'password';
        toggleIcon.classList.replace('fa-eye-slash', 'fa-eye');
      }
    }

    function toggleRePassword() {
      const passwordInput = document.getElementById('tbxRePass');
      const toggleIcon = document.querySelector('.password-toggle');

      if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.classList.replace('fa-eye', 'fa-eye-slash');
      } else {
        passwordInput.type = 'password';
        toggleIcon.classList.replace('fa-eye-slash', 'fa-eye');
      }
    }

    function submitData() {
      var name = document.getElementById('tbxName').value;
      var family = document.getElementById('tbxFamily').value;
      var phone = document.getElementById('tbxPhone').value;
      var pass = document.getElementById('tbxPass').value;
      var repass = document.getElementById('tbxRePass').value;
      var status = document.getElementById('status');
      var loading = document.getElementById('loading');


      if (!name || !family || !phone || !pass) {
        status.innerText = "لطفاً تمام فیلدهای ضروری را پر کنید";
        status.style.color = "var(--danger)";
        status.style.backgroundColor = "#ffebee";
        return;
      }

      if (pass.length < 8) {
        status.innerText = "رمز عبور باید حداقل ۸ کاراکتر باشد";
        status.style.color = "var(--danger)";
        status.style.backgroundColor = "#ffebee";
        return;
      }

      if (pass!=repass) {
        status.innerText = "رمز عبور یکسان وارد نشده است";
        status.style.color = "var(--danger)";
        status.style.backgroundColor = "#ffebee";
        return;
      }

      if (!/^09\d{9}$/.test(phone)) {
        status.innerText = "شماره همراه باید با 09 شروع شده و 11 رقمی باشد";
        status.style.color = "var(--danger)";
        status.style.backgroundColor = "#ffebee";
        return;
      }

      // نمایش لودینگ
      loading.style.display = "flex";
      status.innerText = "";
      status.style.backgroundColor = "transparent";

      fetch("https://script.google.com/macros/s/AKfycbwZHIFnF3GpfJPVmW59RtfBpX9ezRdwuwenmKCrnBhbHbTrtCTi7niywZIJCZ1jw6CI/exec", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: "tbxName=" + encodeURIComponent(name) +
          "&tbxFamily=" + encodeURIComponent(family) +
          "&tbxPhone=" + encodeURIComponent(phone) +
          "&tbxPass=" + encodeURIComponent(pass) +
          "&action=" + encodeURIComponent("register")
      })
        .then(response => response.text())
        .then(raw => {
          loading.style.display = "none";
          try {
            var data = JSON.parse(raw);
            if (data.result === "success") {
              status.innerText = "اطلاعات با موفقیت ثبت شد";
              status.style.color = "var(--success)";
              status.style.backgroundColor = "#e8f5e9";
              setTimeout(function () {
                // آدرس صفحه مقصد
                window.location.href = "index.html";
              }, 2000);

            } else {
              status.innerText = "خطا: " + data.message;
              status.style.color = "var(--danger)";
              status.style.backgroundColor = "#ffebee";
            }
          } catch (e) {
            status.innerText = "پاسخ نامعتبر از سرور: " + raw;
            status.style.color = "var(--danger)";
            status.style.backgroundColor = "#ffebee";
          }
        })
        .catch(error => {
          loading.style.display = "none";
          status.innerText = "خطا در ارسال اطلاعات: " + error;
          status.style.color = "var(--danger)";
          status.style.backgroundColor = "#ffebee";
        });
    }

