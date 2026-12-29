document.addEventListener('DOMContentLoaded', function() {
    setupClipTransition();
    setupHero();
    setupViews();
    setupNextClip();

    // Create transition overlay
    const transitionOverlay = document.createElement('div');
    transitionOverlay.className = 'page-transition';
    document.body.appendChild(transitionOverlay);

    // Fade out before moving to another page of the site
    document.querySelectorAll('a[href]:not([target="_blank"])').forEach(link => {
        link.addEventListener('click', function(e) {
            // Leave new-tab and new-window clicks to the browser
            if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

            // Leave email, phone and external links to the browser
            if (this.origin !== window.location.origin) return;

            // Leave jumps within the current page to the browser
            if (this.hash && this.pathname === window.location.pathname) return;

            // Browsers that animate between pages do not need the black fade
            if ('PageRevealEvent' in window) return;

            e.preventDefault();
            transitionOverlay.classList.add('active');

            // Navigate after a short delay
            setTimeout(() => {
                window.location.href = this.href;
            }, 300);
        });
    });

    // On back/forward the browser restores the page from memory: just clear the overlay
    window.addEventListener('pageshow', function() {
        transitionOverlay.classList.remove('active');
    });

    // Remove transition overlay on page load
    window.addEventListener('load', function() {
        transitionOverlay.classList.remove('active');
    });

    // Handle smooth scrolling for navigation
    setupSmoothScrolling();
    
    // Setup lazy loading for images
    setupLazyLoading();
    
    // Handle header opacity on scroll
    handleHeaderOpacity();
});

// Setup smooth scrolling for anchor links
function setupSmoothScrolling() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            const targetId = this.getAttribute('href');
            
            if (targetId === '#') return;
            
            e.preventDefault();
            
            const targetElement = document.querySelector(targetId);
            
            if (targetElement) {
                window.scrollTo({
                    top: targetElement.offsetTop - 80,
                    behavior: 'smooth'
                });
            }
        });
    });
}

// Setup lazy loading for images
function setupLazyLoading() {
    if ('IntersectionObserver' in window) {
        const imageObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const img = entry.target;
                    const src = img.getAttribute('data-src');
                    
                    if (src) {
                        // Start loading the image
                        img.src = src;
                        img.removeAttribute('data-src');
                        
                        // Add fade-in effect when loaded
                        img.style.opacity = '0';
                        img.onload = function() {
                            img.style.transition = 'opacity 0.5s ease';
                            img.style.opacity = '1';
                        };
                    }
                    
                    observer.unobserve(img);
                }
            });
        }, {
            rootMargin: '50px 0px',
            threshold: 0.1
        });
        
        document.querySelectorAll('img[data-src]').forEach(img => {
            imageObserver.observe(img);
        });
    } else {
        // Fallback for browsers without IntersectionObserver
        document.querySelectorAll('img[data-src]').forEach(img => {
            img.src = img.getAttribute('data-src');
            img.removeAttribute('data-src');
        });
    }
}

// Handle header opacity based on scroll position
function handleHeaderOpacity() {
    const header = document.querySelector('header');
    let lastScrollPosition = 0;
    
    window.addEventListener('scroll', () => {
        const currentScrollPosition = window.pageYOffset;
        
        // Make header more transparent when scrolling down
        if (currentScrollPosition > lastScrollPosition && currentScrollPosition > 100) {
            header.style.opacity = '0.85';
        } else {
            header.style.opacity = '1';
        }
        
        lastScrollPosition = currentScrollPosition;
    });
}

// The clicked picture grows into the player of the clip page, and shrinks back on return
function setupClipTransition() {
    const clip = document.getElementById('clip');

    const release = () => {
        document.querySelectorAll('[data-morph]').forEach(img => {
            img.style.viewTransitionName = '';
            delete img.dataset.morph;
        });
        if (clip) clip.style.viewTransitionName = '';
    };

    const morph = img => {
        release();
        if (clip) clip.style.viewTransitionName = 'none'; // a name may be used only once per page
        img.style.viewTransitionName = 'clip';
        img.dataset.morph = '';
    };

    document.addEventListener('click', e => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const link = e.target.closest('.grid-item a, .hero-clip, .next-clip');
        if (!link) return;
        const img = link.querySelector('img') || document.querySelector('.hero-image.is-current');
        try {
            sessionStorage.setItem('clipStill', JSON.stringify({ page: link.pathname, src: img.currentSrc }));
        } catch (err) { /* storage is blocked: the page works without it */ }
        morph(img);
    });

    window.addEventListener('pagereveal', e => {
        release();
        if (!e.viewTransition) return;
        const activation = window.navigation && navigation.activation;
        if (!activation || !activation.from || !activation.from.url) return;
        if (clip && activation.navigationType !== 'traverse') return;

        const from = new URL(activation.from.url).pathname;
        const link = [...document.querySelectorAll('.grid-item a, .next-clip')].find(a => {
            const box = a.getBoundingClientRect();
            return a.pathname === from && box.bottom > 0 && box.top < window.innerHeight;
        });
        if (!link) return;
        morph(link.querySelector('img'));
        e.viewTransition.finished.then(release, release);
    });

    // Uncover the player once it has loaded
    const player = clip && clip.querySelector('iframe');
    const still = clip && clip.querySelector('.clip-still');
    if (player && still) {
        player.addEventListener('load', () => setTimeout(() => still.classList.add('is-done'), 700));
    }
}

// Opening slideshow on the home page
function setupHero() {
    const hero = document.querySelector('.hero');
    if (!hero) return;

    const header = document.querySelector('header');
    const updateHeader = () => {
        document.body.classList.toggle('at-hero', window.scrollY < hero.offsetHeight - header.offsetHeight);
    };
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
    window.addEventListener('resize', updateHeader);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const images = [...hero.querySelectorAll('.hero-image')];
    const caption = hero.querySelector('.hero-clip');
    const button = hero.querySelector('.hero-pause');
    let current = 0;
    let timer;

    images[0].classList.add('is-moving');

    const load = img => {
        if (!img.dataset.lateSrc) return;
        img.srcset = img.dataset.lateSrcset;
        img.src = img.dataset.lateSrc;
        delete img.dataset.lateSrc;
    };

    const next = () => {
        const old = images[current];
        const index = (current + 1) % images.length;
        const img = images[index];
        if (!img.complete || !img.naturalWidth) return; // still loading: keep this picture a little longer

        old.classList.remove('is-current');
        setTimeout(() => old.classList.remove('is-moving'), 1600);
        img.classList.add('is-current', 'is-moving');
        caption.href = img.dataset.href;
        caption.querySelector('.overlay-artist').textContent = img.dataset.artist;
        caption.querySelector('.overlay-title').textContent = img.dataset.title;
        current = index;
        load(images[(current + 1) % images.length]);
    };

    const play = () => { clearInterval(timer); timer = setInterval(next, 7000); };

    button.hidden = false;
    button.addEventListener('click', () => {
        const paused = hero.classList.toggle('is-paused');
        button.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
        if (paused) clearInterval(timer); else play();
    });

    // Only the first picture loads with the page, the others follow one by one
    const start = () => { load(images[1]); play(); };
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
}

// Switch between the picture grid and the list of titles
function setupViews() {
    const bar = document.querySelector('.view-bar');
    if (!bar) return;
    const grid = document.querySelector('.grid-container');
    const buttons = [...bar.querySelectorAll('button')];

    // In the list, pictures load only for the titles on screen
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => entry.target.classList.toggle('is-near', entry.isIntersecting));
    }, { rootMargin: '100px 0px' });
    grid.querySelectorAll('.grid-item').forEach(item => observer.observe(item));

    const show = list => {
        grid.classList.toggle('is-list', list);
        buttons.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.view === 'list') === list)));
    };
    show(grid.classList.contains('is-list'));

    buttons.forEach(button => button.addEventListener('click', () => {
        show(button.dataset.view === 'list');
        try { sessionStorage.setItem('view', button.dataset.view); } catch (e) { /* storage is blocked */ }
    }));
}

// At the bottom of a clip page, one more scroll opens the next clip
function setupNextClip() {
    const next = document.querySelector('.next-clip');
    if (!next || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const NEEDED = 260; // pixels of scrolling past the end
    let pulled = 0;
    let lastWheel = 0;
    let armed = false;
    let leaving = false;
    let touchStart = null;
    let resetTimer;

    const atEnd = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const setPulled = value => {
        pulled = Math.max(0, value);
        next.style.setProperty('--pulled', Math.min(1, pulled / NEEDED));
    };
    const go = () => {
        if (leaving) return;
        leaving = true;
        next.click();
    };

    window.addEventListener('wheel', e => {
        // The scroll that arrives at the end does not count, only a new one that starts there
        const newGesture = e.timeStamp - lastWheel > 160;
        lastWheel = e.timeStamp;
        if (!atEnd() || e.deltaY <= 0 || e.ctrlKey) {
            armed = false;
            setPulled(0);
            return;
        }
        if (newGesture) armed = true;
        if (!armed) return;
        setPulled(pulled + e.deltaY * (e.deltaMode === 1 ? 30 : 1));
        clearTimeout(resetTimer);
        if (pulled >= NEEDED) go();
        else resetTimer = setTimeout(() => setPulled(0), 900);
    }, { passive: true });

    window.addEventListener('touchstart', e => {
        touchStart = e.touches.length === 1 && atEnd() ? e.touches[0].clientY : null;
    }, { passive: true });
    window.addEventListener('touchmove', e => {
        if (touchStart !== null) setPulled((touchStart - e.touches[0].clientY) * 2.2);
    }, { passive: true });
    window.addEventListener('touchend', () => {
        if (touchStart !== null && pulled >= NEEDED) go(); else setPulled(0);
        touchStart = null;
    });
    window.addEventListener('touchcancel', () => { touchStart = null; setPulled(0); });

    window.addEventListener('pageshow', () => { leaving = false; armed = false; setPulled(0); });
}
