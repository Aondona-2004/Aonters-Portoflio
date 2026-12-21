# AONTERS website architecture

```text
AONTERS GLOBAL SERVICES
|
+-- Corporate identity
|   +-- About
|   +-- Mission, vision and values
|   +-- Approach
|
+-- Technology education
|   +-- Computer fundamentals
|   +-- Digital skills
|   +-- Excel and productivity
|   +-- Training enquiries
|
+-- Software and automation
|   +-- Website development
|   +-- Business software
|   +-- Excel systems and dashboards
|   +-- Automation and AI-enabled workflows
|   +-- Product development
|
+-- Institutional solutions
|   +-- Schools
|   +-- Skills training centres
|   +-- Cooperatives
|   +-- Small businesses
|
+-- Shared corporate infrastructure
    +-- Contact and enquiries
    +-- Insights and resources
    +-- Privacy notice
    +-- Shared design system and navigation
```

## Implementation decisions
- Static multi-page HTML for clear page purpose, crawlable content and easy hosting.
- One shared stylesheet and JavaScript file to keep the interface consistent.
- Three connected institutional pillars under one AONTERS identity.
- Existing logo and portfolio paths preserved; missing assets degrade gracefully.
- No fabricated street address, legal certification, testimonials, metrics or product availability.
- Contact form remains mailto-based until a verified server-side endpoint is configured.

## Launch checklist
- [ ] Copy existing logo to `images/logo.png`.
- [ ] Copy existing portfolio images to `images/portfolio/`.
- [ ] Confirm official business address and contact details.
- [ ] Review and approve mission, vision and service descriptions.
- [ ] Confirm actual product statuses and approved case studies.
- [ ] Complete privacy notice and retention policy review.
- [ ] Choose and configure a verified contact-form backend if required.
- [ ] Add canonical URLs, sitemap and robots rules after domain confirmation.
- [ ] Test on mobile, tablet and desktop.
- [ ] Test keyboard, screen-reader labels, contrast and form validation.
- [ ] Run Lighthouse, Rich Results Test and Search Console checks.
