function togglePassword(inputId, toggle) {
    const input = document.getElementById(inputId);
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    toggle.innerHTML = isPassword
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
}

document.addEventListener('DOMContentLoaded', () => {
    const authBox = document.querySelector('.auth-box');

    // Entrance animation
    authBox.classList.add('lock-enter');
    setTimeout(() => authBox.classList.remove('lock-enter'), 900);

    // Intercept switch links (Login <-> Sign Up)
    const switchLink = document.querySelector('.switch a');
    if (switchLink) {
        switchLink.addEventListener('click', (e) => {
            e.preventDefault();
            const href = switchLink.getAttribute('href');
            authBox.classList.add('shrink-out');
            setTimeout(() => { window.location.href = href; }, 550);
        });
    }

    // Intercept LOGIN form submit for lock-unlock animation
    const loginForm = document.querySelector('form[action*="login"]');
    if (loginForm && !window.location.pathname.includes('signup')) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();

            // Create the unlock overlay
            const overlay = document.createElement('div');
            overlay.className = 'lock-overlay';
            overlay.innerHTML = `
                <div class="lock-scene">
                    <div class="lock-body">
                        <div class="lock-shackle"></div>
                        <div class="lock-base">
                            <div class="lock-keyhole"></div>
                        </div>
                    </div>
                    <div class="lock-key">🔑</div>
                    <div class="unlock-text">Unlocking...</div>
                    <div class="access-text">Access Granted ✓</div>
                </div>
            `;
            document.body.appendChild(overlay);

            // Step 1: Shrink the auth box
            authBox.classList.add('shrink-out');

            // Step 2: Show the overlay after box shrinks
            setTimeout(() => {
                overlay.classList.add('active');
            }, 400);

            // Step 3: Key moves to keyhole
            setTimeout(() => {
                overlay.classList.add('key-insert');
            }, 900);

            // Step 4: Key turns, lock shakes
            setTimeout(() => {
                overlay.classList.add('key-turn');
            }, 1400);

            // Step 5: Lock opens
            setTimeout(() => {
                overlay.classList.add('lock-open');
            }, 1900);

            // Step 6: Show "Access Granted"
            setTimeout(() => {
                overlay.classList.add('granted');
            }, 2300);

            // Step 7: Everything dissolves, submit form
            setTimeout(() => {
                overlay.classList.add('fade-out');
                sessionStorage.setItem('cwt-from-login', 'true');
                loginForm.submit();
            }, 2900);
        });
    }
});
