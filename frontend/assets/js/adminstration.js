// منوی همبرگری
        const menuButton = document.getElementById("menuButton");
        const sideMenu = document.getElementById("sideMenu");

        menuButton.addEventListener("click", (event) => {
            event.stopPropagation(); // جلوگیری از انتشار رویداد به سند
            if (sideMenu.style.width === "250px") {
                sideMenu.style.width = "0";
            } else {
                sideMenu.style.width = "250px";
            }
        });

        // بستن منو همبرگری با کلیک خارج از آن
        document.addEventListener("click", (event) => {
            // اگر منو باز است و کلیک خارج از منو و خارج از دکمه همبرگری باشد
            if (sideMenu.style.width === "250px" &&
                !sideMenu.contains(event.target) &&
                !menuButton.contains(event.target)) {
                sideMenu.style.width = "0";
            }
        });

        // جلوگیری از بسته شدن منو همبرگری هنگام کلیک روی خود منو
        sideMenu.addEventListener("click", (event) => {
            event.stopPropagation();
        });

        // بارگذاری اطلاعات کاربر
        document.addEventListener("DOMContentLoaded", () => {
            const name = localStorage.getItem("name") || "نام";
            const family = localStorage.getItem("family") || "نام‌خانوادگی";

            document.querySelector("#dashboard .username").textContent =
                name + " " + family + " عزیز خوش آمدید ";

            const role = localStorage.getItem("access");
            if (role && role.toUpperCase() === "ADMIN") {
                const adminBtn = document.createElement("a");
                adminBtn.href = "adminstration.html";
                adminBtn.textContent = "داشبورد مدیریت";
                adminBtn.id = "admin-panel-btn";

                const logoutBtn = document.getElementById("logout");
                sideMenu.insertBefore(adminBtn, logoutBtn);
            }
        });

        // سیستم تب‌ها با iframe
        document.querySelectorAll('.tab-item').forEach(tab => {
            tab.addEventListener('click', () => {
                // غیرفعال کردن تب فعال قبلی
                document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));

                // فعال کردن تب جدید
                tab.classList.add('active');
                const panelId = 'panel-' + tab.dataset.tab;
                const panel = document.getElementById(panelId);
                panel.classList.add('active');

                // لود کردن iframe اگر قبلاً لود نشده
                const iframe = panel.querySelector('iframe');
                const src = tab.dataset.src;

                if (iframe.src === 'about:blank' || iframe.src.includes('about:blank')) {
                    iframe.src = src;
                }
            });
        });

        // پیش‌لود iframe اول
        document.getElementById('iframe-personal').src = 'visiting_area.html';

