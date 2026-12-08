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

        // Admin page identity and access are confirmed by the server session.
        document.addEventListener("DOMContentLoaded", async () => {
            try {
                const session = await window.AuthClient.me();
                const user = session.user;
                if (user.roleCode !== "ADMIN") {
                    window.location.replace("5s_question.html");
                    return;
                }
                const welcome = document.querySelector("#dashboard .username");
                if (welcome) welcome.textContent = user.firstName + " " + user.lastName + " عزیز خوش آمدید ";
                document.getElementById('iframe-personal').src = 'visiting_area.html';
            } catch (error) {
                console.error("اعتبار نشست کاربر تأیید نشد:", error);
                window.location.replace("index.html");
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

