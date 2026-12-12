(() => {
    const root = document.documentElement;
    const storageKey = 'osource-theme';
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

    try {
        const savedTheme = window.localStorage.getItem(storageKey);

        if (savedTheme === 'light' || savedTheme === 'dark') {
            root.dataset.theme = savedTheme;
        }
    } catch {
        // Without storage, follow the system theme until the visitor chooses.
    }

    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.querySelector('[data-theme-toggle]');
        if (!toggle) return;

        const isDark = () => root.dataset.theme
            ? root.dataset.theme === 'dark'
            : systemTheme.matches;

        const updateToggle = () => {
            toggle.setAttribute('aria-pressed', String(isDark()));
        };

        toggle.addEventListener('click', () => {
            const theme = isDark() ? 'light' : 'dark';
            root.dataset.theme = theme;
            updateToggle();

            try {
                window.localStorage.setItem(storageKey, theme);
            } catch {
                // The current page still honours the choice without storage.
            }
        });

        systemTheme.addEventListener('change', updateToggle);
        updateToggle();
        toggle.hidden = false;
    });
})();
