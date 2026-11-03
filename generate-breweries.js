const fs = require('fs');
const path = require('path');
const https = require('https');
const { marked } = require('marked');

// ===== CONFIGURATION =====
const API_URL = 'https://api.openbrewerydb.org/v1/breweries?by_state=new_york&per_page=200';
const SITE_URL = 'https://flatbushbrewery.com';
const POSTS_DIR = 'posts';
const GA_ID = 'G-P3Q6YGCYVJ';

// ===== DATA FETCHING =====

function fetchBreweries() {
    return new Promise((resolve, reject) => {
        https.get(API_URL, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (e) {
                    reject(e);
                }
            });
        }).on('error', reject);
    });
}

function filterBreweries(breweries) {
    return breweries.filter(b =>
        b.brewery_type !== 'closed' &&
        b.name &&
        b.city &&
        b.address_1 &&
        b.latitude &&
        b.longitude &&
        !b.name.toLowerCase().includes('closed') &&
        !b.name.toLowerCase().includes('defunct')
    );
}

// ===== HELPERS =====

function createSlug(name) {
    return name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

function loadTemplate(name) {
    const templatePath = `templates/${name}.html`;
    if (fs.existsSync(templatePath)) {
        return fs.readFileSync(templatePath, 'utf8');
    }
    console.warn(`⚠️  Template not found: ${templatePath}`);
    return '';
}

function renderTemplate(template, variables) {
    let result = template;
    for (const [key, value] of Object.entries(variables)) {
        result = result.split(`{{${key}}}`).join(value);
    }
    return result;
}

function formatType(type) {
    return (type || '').replace(/_/g, ' ');
}

// ===== BLOG SYSTEM =====

function parseFrontMatter(raw) {
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!match) {
        throw new Error('Post is missing front matter (--- block at the top)');
    }

    const meta = {};
    match[1].split(/\r?\n/).forEach(line => {
        const idx = line.indexOf(':');
        if (idx > -1) {
            meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        }
    });

    return { meta, body: match[2] };
}

function loadPosts() {
    if (!fs.existsSync(POSTS_DIR)) {
        console.warn(`⚠️  No ${POSTS_DIR}/ folder found. Skipping blog posts.`);
        return [];
    }

    return fs.readdirSync(POSTS_DIR)
        .filter(file => file.endsWith('.md'))
        .map(file => {
            const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
            const { meta, body } = parseFrontMatter(raw);

            return {
                slug: file.replace(/\.md$/, ''),
                title: meta.title || file,
                description: meta.description || '',
                date: meta.date || '',
                html: marked.parse(body)
            };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function formatDate(dateString) {
    if (!dateString) return '';
    const d = new Date(dateString + 'T00:00:00');
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function generateBlogPostPage(post) {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID,
	TITLE: `${post.title} | Flatbush Brewery`,
        DESCRIPTION: post.description,
        CSS_PATH: '../',
        BASE_PATH: '../',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <div class="breadcrumb">
                <a href="../blog.html">← Back to Blog</a>
            </div>
            <h1>${post.title}</h1>
            <p class="blog-meta">${formatDate(post.date)}</p>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '../' });

    const mainContent = `
    <main class="container">
        <article class="content-page blog-post">
            ${post.html}
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

// Build the blog listing page (blog.html) from all posts
function generateBlogPage(posts) {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: 'New York Brewery Blog - Craft Beer Guides | Flatbush Brewery',
        DESCRIPTION: 'Craft beer guides, brewery tours, and NYC beer culture stories.',
        CSS_PATH: '',
        BASE_PATH: '',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <h1>New York Brewery Blog</h1>
            <p class="subtitle">Craft beer guides and stories from New York</p>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '' });

    const cards = posts.length === 0
        ? '<p>New articles coming soon.</p>'
        : posts.map(post => `
            <div class="blog-card">
                <h2><a href="blog/${post.slug}.html">${post.title}</a></h2>
                <p class="blog-meta">${formatDate(post.date)}</p>
                <p>${post.description}</p>
                <a href="blog/${post.slug}.html" class="read-more">Read More →</a>
            </div>`).join('\n');

    const mainContent = `
    <main class="container">
        <section class="blog-grid">
            ${cards}
        </section>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

// ===== BREWERY PAGES =====

function generateBreweryPage(brewery) {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID,
	TITLE: `${brewery.name} - ${brewery.city}, NY | Flatbush Brewery`,
        DESCRIPTION: `Visit ${brewery.name}, a ${formatType(brewery.brewery_type)} brewery in ${brewery.city}, New York.`,
        CSS_PATH: '../',
        BASE_PATH: '../',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <div class="breadcrumb">
                <a href="../index.html">← All NY Breweries</a>
            </div>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '../' });

    const mainContent = `
    <main class="brewery-detail">
        <article>
            <h1>${brewery.name}</h1>
            <p class="brewery-type">${formatType(brewery.brewery_type)}</p>

            <section class="location-info">
                <h2>Location</h2>
                <address>
                    ${brewery.address_1}<br>
                    ${brewery.address_2 ? brewery.address_2 + '<br>' : ''}
                    ${brewery.city}, ${brewery.state} ${brewery.postal_code}
                </address>

                ${brewery.phone ? `
                <p class="phone">
                    <strong>Phone:</strong>
                    <a href="tel:${brewery.phone}">${brewery.phone}</a>
                </p>` : ''}

                ${brewery.website_url ? `
                <p class="website">
                    <a href="${brewery.website_url}" target="_blank" rel="noopener nofollow" class="btn">
                        Visit Official Website →
                    </a>
                </p>` : ''}
            </section>

            <section class="about">
                <h2>About ${brewery.name}</h2>
                <p>Located in ${brewery.city}, ${brewery.name} is a ${formatType(brewery.brewery_type)} brewery serving the New York craft beer community.</p>
                <p><em>Check their website or call ahead for current hours and taproom availability.</em></p>
            </section>

            <section class="map">
                <h2>Map &amp; Directions</h2>
                <p>
                    <a href="https://www.google.com/maps/search/?api=1&query=${brewery.latitude},${brewery.longitude}"
                       target="_blank"
                       rel="noopener"
                       class="btn btn-secondary">
                        Get Directions on Google Maps →
                    </a>
                </p>
            </section>

            <section class="nearby">
                <h2>Explore More Breweries</h2>
                <p><a href="../index.html">Browse all NY breweries</a></p>
            </section>
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

function generateIndexPage(breweries) {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: 'New York Breweries Guide - Find Craft Breweries in New York | Flatbush Brewery',
        DESCRIPTION: `Discover ${breweries.length}+ craft breweries across New York. Find brewery locations, hours, and contact information.`,
        CSS_PATH: '',
        BASE_PATH: '',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <div class="logo">
                <img src="img/flatbush-brewery-logo.webp" alt="Flatbush Brewery Logo" onerror="this.style.display='none'">
            </div>
            <h1>New York Breweries</h1>
            <p class="subtitle">Discover ${breweries.length} craft breweries across NY</p>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '' });

    const breweryCards = breweries.map(b => {
        const slug = createSlug(b.name);
        return `
        <div class="brewery-card">
            <h2><a href="brewery/${slug}.html">${b.name}</a></h2>
            <p class="city">${b.city}, NY</p>
            <p class="type">${formatType(b.brewery_type)}</p>
            ${b.website_url ? `<a href="${b.website_url}" target="_blank" rel="noopener nofollow" class="external">Website →</a>` : ''}
        </div>`;
    }).join('\n');

    const mainContent = `
    <main class="container">
        <section class="intro">
            <p>Welcome to the most comprehensive guide to craft breweries in New York. From Brooklyn's bustling beer scene to hidden gems in Beacon, find your next favorite brewery.</p>
        </section>

        <section class="brewery-grid">
            ${breweryCards}
        </section>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

// ===== NEIGHBORHOOD PAGES =====

function groupByCity(breweries) {
    const byCity = {};
    breweries.forEach(b => {
        if (!byCity[b.city]) byCity[b.city] = [];
        byCity[b.city].push(b);
    });
    return byCity;
}

function generateNeighborhoodsPage(breweries) {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');
    const byCity = groupByCity(breweries);

    const sortedCities = Object.keys(byCity).sort((a, b) => byCity[b].length - byCity[a].length);

    const cityCards = sortedCities.map(city => {
        const count = byCity[city].length;
        const slug = createSlug(city);
        return `
                <div class="neighborhood-card">
                    <h2>${city}</h2>
                    <p>${count} ${count === 1 ? 'brewery' : 'breweries'}</p>
                    <a href="neighborhoods/${slug}.html" class="btn">Explore ${city} →</a>
                </div>`;
    }).join('\n');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: 'NY Brewery Neighborhoods - Find Breweries by Area | Flatbush Brewery',
        DESCRIPTION: 'Explore NY breweries by neighborhood. Brooklyn, Manhattan, Queens, Bronx, and Staten Island craft beer scenes.',
        CSS_PATH: '',
        BASE_PATH: '',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <h1>Breweries by Neighborhood</h1>
            <p class="subtitle">Explore NY craft beer scene by area</p>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '' });

    const mainContent = `
    <main class="container">
        <article class="content-page">
            <section class="intro">
                <p>Each New York neighborhood has its own unique brewery culture. Explore by city to discover local favorites.</p>
            </section>

            <section class="neighborhoods-grid">
                ${cityCards}
            </section>
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

function generateNeighborhoodPage(city, breweries) {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const breweryList = breweries.map(b => {
        const bSlug = createSlug(b.name);
        return `
                <div class="brewery-card">
                    <h3><a href="../brewery/${bSlug}.html">${b.name}</a></h3>
                    <p class="type">${formatType(b.brewery_type)}</p>
                    <p class="address">${b.address_1}</p>
                    ${b.website_url ? `<a href="${b.website_url}" target="_blank" rel="noopener nofollow" class="external">Website →</a>` : ''}
                </div>`;
    }).join('\n');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: `Breweries in ${city}, NY - Complete Guide | Flatbush Brewery`,
        DESCRIPTION: `Discover ${breweries.length} craft breweries in ${city}, New York. Find locations, hours, and what to drink.`,
        CSS_PATH: '../',
        BASE_PATH: '../',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <div class="breadcrumb">
                <a href="../neighborhoods.html">← All Neighborhoods</a>
            </div>
            <h1>Breweries in ${city}</h1>
            <p class="subtitle">${breweries.length} craft ${breweries.length === 1 ? 'brewery' : 'breweries'}</p>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '../' });

    const mainContent = `
    <main class="container">
        <article class="content-page">
            <section class="intro">
                <p>${city} is home to ${breweries.length} craft ${breweries.length === 1 ? 'brewery' : 'breweries'}. Explore the local beer scene below.</p>
            </section>

            <section class="brewery-grid">
                ${breweryList}
            </section>
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

// ===== ABOUT AND CONTACT PAGES =====

function generateAboutPage() {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: 'About Us - NY Brewery Directory | Flatbush Brewery',
        DESCRIPTION: 'Learn about Flatbush Brewery, your trusted guide to discovering the best craft breweries across New York.',
        CSS_PATH: '',
        BASE_PATH: '',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <h1>About Flatbush Brewery</h1>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '' });

    const mainContent = `
    <main class="container">
        <article class="content-page">
            <section>
                <h2>Our Mission</h2>
                <p>Flatbush Brewery is your comprehensive guide to discovering the vibrant craft beer scene across New York. We're passionate about connecting beer enthusiasts with the incredible breweries that make NY one of the world's great beer destinations.</p>
            </section>

            <section>
                <h2>What We Do</h2>
                <p>We maintain an up-to-date directory of craft breweries across New York. Whether you're looking for a neighborhood taproom in Brooklyn, a production brewery in Queens, or a hidden gem upstate, we help you find it.</p>

                <p>Our directory includes:</p>
                <ul>
                    <li>Brewery locations and contact information</li>
                    <li>Types of breweries (microbrewery, brewpub, taproom)</li>
                    <li>Direct links to brewery websites</li>
                    <li>Easy-to-use search and filtering</li>
                </ul>
            </section>

            <section>
                <h2>Why Choose Flatbush Brewery?</h2>
                <div class="features">
                    <div class="feature">
                        <h3>🍺 Comprehensive Coverage</h3>
                        <p>We track breweries across all NY neighborhoods and regions.</p>
                    </div>
                    <div class="feature">
                        <h3>🔄 Regular Updates</h3>
                        <p>Our directory is updated regularly to ensure accuracy and include new openings.</p>
                    </div>
                    <div class="feature">
                        <h3>🗺️ Easy Navigation</h3>
                        <p>Find breweries by neighborhood, type, or browse our complete list.</p>
                    </div>
                    <div class="feature">
                        <h3>📱 Mobile Friendly</h3>
                        <p>Access brewery information on the go, wherever you are.</p>
                    </div>
                </div>
            </section>

            <section>
                <h2>For Brewery Owners</h2>
                <p>Are you a brewery owner? We'd love to feature your brewery! If your information is missing or needs updating, please <a href="contact.html">contact us</a> and we'll make sure your brewery is accurately represented.</p>
                <p>We also offer sponsored listing opportunities to help promote your brewery to craft beer enthusiasts across NY. <a href="contact.html">Get in touch</a> to learn more.</p>
            </section>

            <section>
                <h2>Supporting NY's Craft Beer Community</h2>
                <p>New York has one of the most dynamic craft beer scenes in the country. From pioneering breweries to exciting new taprooms, NY breweries represent creativity, quality, and community.</p>
                <p>Our goal is to help more people discover these local businesses and support the brewers who make NY's beer scene special.</p>
            </section>

            <section class="cta-section">
                <h2>Ready to Explore?</h2>
                <p><a href="index.html" class="btn">Browse All NY Breweries →</a></p>
            </section>
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

//Contact page
function generateContactPage() {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: 'Contact Us - NY Brewery Directory | Flatbush Brewery',
        DESCRIPTION: 'Contact Flatbush Brewery to submit brewery information, report updates, or inquire about advertising opportunities.',
        CSS_PATH: '',
        BASE_PATH: '',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <h1>Contact Us</h1>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '' });

    const mainContent = `
    <main class="container">
        <article class="content-page">
            <section class="contact-intro">
                <p>Have a question, suggestion, or want to update brewery information? We'd love to hear from you!</p>
            </section>

            <div class="contact-info">
                <section>
                    <h2>Quick Links</h2>
                    <ul class="contact-links">
                        <li>📧 <strong>Email:</strong> <a href="mailto:info@flatbushbrewery.com">info@flatbushbrewery.com</a></li>
                        <li>🍺 <a href="index.html">Browse All Breweries</a></li>
                        <li>ℹ️ <a href="about.html">About Us</a></li>
                    </ul>
                </section>

                <section>
                    <h2>For Brewery Owners</h2>
                    <p>If you own or manage a brewery and would like to:</p>
                    <ul>
                        <li>Add your brewery to our directory</li>
                        <li>Update existing information</li>
                        <li>Request removal of a closed location</li>
                        <li>Explore sponsored listings</li>
                    </ul>
                    <p>Please email us directly at <a href="mailto:info@flatbushbrewery.com">info@flatbushbrewery.com</a>.</p>
                </section>

                <section>
                    <h2>Response Time</h2>
                    <p>We typically respond to all inquiries within 24-48 hours. For urgent brewery updates or corrections, please mention "URGENT" in your email subject line.</p>
                </section>

                <section>
                    <h2>Advertising Opportunities</h2>
                    <p>Interested in reaching NY craft beer enthusiasts? We offer various advertising and sponsorship opportunities. Email us to learn more about featured listings and display advertising.</p>
                </section>
            </div>
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

// ===== PRIVACY PAGE =====

function generatePrivacyPage() {
    const header = loadTemplate('header');
    const footer = loadTemplate('footer');
    const lastUpdated = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    const headerHtml = renderTemplate(header, {
        GA_ID: GA_ID, 
	TITLE: 'Privacy Policy | Flatbush Brewery',
        DESCRIPTION: 'Read the Flatbush Brewery privacy policy, including how we handle data, cookies, and third-party services.',
        CSS_PATH: '',
        BASE_PATH: '',
        HEAD_EXTRA: '',
        HEADER_CONTENT: `
            <h1>Privacy Policy</h1>
            <p class="subtitle">Last updated: ${lastUpdated}</p>
        `
    });

    const footerHtml = renderTemplate(footer, { BASE_PATH: '' });

    const mainContent = `
    <main class="container">
        <article class="content-page">
            <section>
                <h2>Overview</h2>
                <p>Flatbush Brewery is a free directory of craft breweries in New York. This policy explains what information we collect when you visit our website and how it is used.</p>
            </section>

            <section>
                <h2>Information We Collect</h2>
                <p>We do not require you to create an account or provide personal information to browse the site. If you email us, we receive the address and content of your message so we can reply.</p>
            </section>

            <section>
                <h2>Analytics and Cookies</h2>
                <p>We use Google Analytics to understand how visitors use the site, such as which pages are popular. Google Analytics may set cookies and collects anonymous usage data, including your approximate location, browser type, and pages viewed. You can opt out with the <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noopener">Google Analytics Opt-out Browser Add-on</a> or by blocking cookies in your browser settings.</p>
            </section>

            <section>
                <h2>Advertising</h2>
                <p>This site may display advertisements from third-party networks, such as Google AdSense. These providers may use cookies to show ads based on your prior visits to this site or other sites. You can manage personalized advertising through <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener">Google Ads Settings</a>.</p>
            </section>

            <section>
                <h2>Brewery Information</h2>
                <p>Brewery details such as names, addresses, phone numbers, and websites are obtained from the public Open Brewery DB dataset. We make reasonable efforts to keep listings accurate, but we are not responsible for changes made by the businesses. Brewery owners can contact us to request corrections or removal.</p>
            </section>

            <section>
                <h2>Third-Party Links</h2>
                <p>Our site links to brewery websites, social media pages, and map services. These sites have their own privacy policies, which we do not control.</p>
            </section>

            <section>
                <h2>Children's Privacy</h2>
                <p>This site is not directed to children under 13, and we do not knowingly collect personal information from children.</p>
            </section>

            <section>
                <h2>Changes to This Policy</h2>
                <p>We may update this policy from time to time. The "Last updated" date at the top of this page shows when it was last revised.</p>
            </section>

            <section>
                <h2>Contact Us</h2>
                <p>If you have questions about this policy, email us at <a href="mailto:info@flatbushbrewery.com">info@flatbushbrewery.com</a> or visit our <a href="contact.html">contact page</a>.</p>
            </section>
        </article>
    </main>
    `;

    return headerHtml + mainContent + footerHtml;
}

// ===== END PRIVACY PAGE =====


// ===== SITEMAP =====

function generateSitemap(breweries, posts) {
    const today = new Date().toISOString().split('T')[0];

    const staticPages = ['', 'about.html', 'contact.html', 'blog.html', 'neighborhoods.html', 'privacy.html']
        .map(p => `  <url>
    <loc>${SITE_URL}/${p}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`).join('\n');

    const postUrls = posts.map(p => `  <url>
    <loc>${SITE_URL}/blog/${p.slug}.html</loc>
    <lastmod>${p.date || today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`).join('\n');

    const breweryUrls = breweries.map(b => `  <url>
    <loc>${SITE_URL}/brewery/${createSlug(b.name)}.html</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticPages}
${postUrls}
${breweryUrls}
</urlset>`;
}

// ===== MAIN =====

async function main() {
    console.log('🍺 Flatbush Brewery - NY Breweries Generator');
    console.log('='.repeat(50));

    console.log('\n📡 Fetching brewery data from Open Brewery DB API...');
    const allBreweries = await fetchBreweries();
    console.log(`✓ Found ${allBreweries.length} breweries`);

    const activeBreweries = filterBreweries(allBreweries);
    console.log(`✓ Filtered to ${activeBreweries.length} active breweries with complete data`);

    // Create output folders
    if (!fs.existsSync('brewery')) fs.mkdirSync('brewery');
    if (!fs.existsSync('neighborhoods')) fs.mkdirSync('neighborhoods');
    if (!fs.existsSync('blog')) fs.mkdirSync('blog');
    // Warn if the Google Analytics placeholder was never replaced
    if (loadTemplate('header').includes('G-XXXXXXXXXX')) {
        console.warn('⚠️  templates/header.html still contains the G-XXXXXXXXXX placeholder');
    }
    

    // Brewery pages
    console.log('\n📄 Generating brewery pages...');
    activeBreweries.forEach(brewery => {
        fs.writeFileSync(`brewery/${createSlug(brewery.name)}.html`, generateBreweryPage(brewery));
    });
    console.log(`✓ Created ${activeBreweries.length} brewery pages`);

    // Core pages
    fs.writeFileSync('index.html', generateIndexPage(activeBreweries));
    console.log('✓ Created index.html');

    fs.writeFileSync('about.html', generateAboutPage());
    console.log('✓ Created about.html');

    fs.writeFileSync('contact.html', generateContactPage());
    console.log('✓ Created contact.html');

    fs.writeFileSync('privacy.html', generatePrivacyPage());
    console.log('✓ Created privacy.html');

    // Blog
    const posts = loadPosts();
    posts.forEach(post => {
        fs.writeFileSync(`blog/${post.slug}.html`, generateBlogPostPage(post));
    });
    console.log(`✓ Created ${posts.length} blog post pages`);

    fs.writeFileSync('blog.html', generateBlogPage(posts));
    console.log('✓ Created blog.html');

    // Neighborhoods
    fs.writeFileSync('neighborhoods.html', generateNeighborhoodsPage(activeBreweries));
    console.log('✓ Created neighborhoods.html');

    const byCity = groupByCity(activeBreweries);
    console.log('\n📍 Generating neighborhood pages...');
    Object.keys(byCity).forEach(city => {
        fs.writeFileSync(`neighborhoods/${createSlug(city)}.html`, generateNeighborhoodPage(city, byCity[city]));
    });
    console.log(`✓ Created ${Object.keys(byCity).length} neighborhood pages`);

    // Sitemap
    fs.writeFileSync('sitemap.xml', generateSitemap(activeBreweries, posts));
    console.log('✓ Created sitemap.xml');

    console.log('\n' + '='.repeat(50));
    console.log('🎉 Success! Your site is ready!');
    console.log('='.repeat(50));
    console.log('\n💡 To modify content:');
    console.log('   • Edit templates/header.html and templates/footer.html');
    console.log('   • Write blog posts in posts/*.md');
    console.log('   • Edit css/style.css for styling');
    console.log('   • Then run: node generate-breweries.js\n');
}

main().catch(error => {
    console.error('❌ Error:', error.message);
    process.exit(1);
});
