"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";

const capabilities = [
  {
    number: "01",
    icon: "✳",
    title: "AI-assisted modeling",
    copy: "Turn a product brief into a structured schema proposal. Review tables, fields, relationships, and warnings before applying anything.",
    tag: "OPENAI · STRUCTURED OUTPUTS"
  },
  {
    number: "02",
    icon: "⌘",
    title: "Real-time collaboration",
    copy: "Work on one shared schema with project roles, presence, and conflict-safe document updates powered by Yjs.",
    tag: "YJS · HOCUSPOCUS"
  },
  {
    number: "03",
    icon: "⌁",
    title: "SQL & migration review",
    copy: "Generate SQL in the browser editor and inspect PostgreSQL migration changes before they reach a database.",
    tag: "DDL · SCHEMA DIFF"
  }
];

const editorFormats = ["PostgreSQL", "MySQL 8", "SQLite", "JSON", "PNG"];
const platformStack = ["Next.js", "React", "TypeScript", "Supabase", "OpenAI API", "Yjs", "Hocuspocus", "PostgreSQL"];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className={"marketing-brand" + (compact ? " marketing-brand-compact" : "")} aria-label="ERD Craft home">
      <span className="marketing-brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <rect x="3.5" y="4" width="10" height="9" rx="2" />
          <rect x="18.5" y="19" width="10" height="9" rx="2" />
          <path d="M13.5 8.5h4a3 3 0 0 1 3 3v4.5M18.5 23.5h-4a3 3 0 0 1-3-3V16" />
          <circle cx="16" cy="16" r="2.1" />
        </svg>
      </span>
      <span>ERD <b>Craft</b></span>
    </Link>
  );
}

function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy?: string }) {
  return (
    <div className="marketing-section-heading">
      <span className="marketing-kicker">{eyebrow}</span>
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}

function ProductPreview() {
  const [selectedTable, setSelectedTable] = useState("orders");
  const tableInsights: Record<string, { title: string; copy: string }> = {
    users: { title: "Keep identity in one place", copy: "User details live once. Orders can reference the same user through a foreign key." },
    orders: { title: "Make every order traceable", copy: "The user_id mapping connects each order to its owner without duplicating user data." },
    products: { title: "Separate catalogue from sales", copy: "Product details stay reusable while order items preserve what was purchased." },
    order_items: { title: "Model the many-to-many", copy: "A junction table connects orders and products, with quantity stored on the relationship." }
  };
  const insight = tableInsights[selectedTable] || {
    title: "Explore the relationships",
    copy: "Select a table to see how it connects to the rest of this example schema."
  };
  return (
    <div className="marketing-product-window" aria-label="Illustrative ERD Craft workspace preview">
      <div className="marketing-window-top">
        <div className="marketing-window-dots"><i /><i /><i /></div>
        <div className="marketing-window-title"><span className="marketing-mini-mark">E</span> ERD CRAFT <span>/</span> INTERACTIVE PREVIEW</div>
        <div className="marketing-window-status"><i /> LOCAL PREVIEW</div>
      </div>
      <div className="marketing-workspace-toolbar">
        <div><span className="marketing-toolbar-icon">▦</span><b>commerce_core</b><span className="marketing-toolbar-branch">main</span></div>
        <div className="marketing-toolbar-actions"><span>Schema</span><span>SQL</span><span>Review</span><b>Share</b></div>
      </div>
      <div className="marketing-workspace-body">
        <aside className="marketing-code-panel">
          <div className="marketing-panel-title"><span>SCHEMA.SQL</span><small>POSTGRESQL</small></div>
          <div className="marketing-code-lines" aria-hidden="true">
            <div><em>01</em><span className="code-purple">CREATE TABLE</span> <b>users</b> (</div>
            <div><em>02</em> &nbsp;id <i>UUID</i> <strong>PRIMARY KEY</strong>,</div>
            <div><em>03</em> &nbsp;email <i>TEXT</i> <strong>UNIQUE</strong>,</div>
            <div><em>04</em> &nbsp;created_at <i>TIMESTAMP</i></div>
            <div><em>05</em> );</div>
            <div className="code-gap"><em>06</em></div>
            <div><em>07</em><span className="code-purple">CREATE TABLE</span> <b>orders</b> (</div>
            <div><em>08</em> &nbsp;id <i>UUID</i> <strong>PRIMARY KEY</strong>,</div>
            <div><em>09</em> &nbsp;user_id <i>UUID</i> <span className="code-teal">REFERENCES</span></div>
            <div><em>10</em> &nbsp; &nbsp;users(id),</div>
            <div><em>11</em> &nbsp;total <i>NUMERIC(10,2)</i></div>
            <div><em>12</em> );</div>
          </div>
          <div className="marketing-code-footer"><span>●</span> Schema source · illustrative</div>
        </aside>
        <div className="marketing-diagram-panel">
          <div className="marketing-diagram-grid" />
          <svg className="marketing-connectors" viewBox="0 0 640 390" preserveAspectRatio="none" aria-hidden="true">
            <path d="M176 93 C225 93 218 151 266 151" />
            <path d="M390 151 C432 151 426 80 469 80" />
            <path d="M390 178 C431 178 426 265 469 265" />
            <path d="M176 294 C224 294 218 211 266 211" />
            <circle cx="266" cy="151" r="3" /><circle cx="469" cy="80" r="3" /><circle cx="469" cy="265" r="3" />
          </svg>
          <button type="button" className={"marketing-erd-node node-users" + (selectedTable === "users" ? " is-selected" : "")} onClick={() => setSelectedTable("users")} aria-pressed={selectedTable === "users"} aria-label="Inspect users table">
            <div><span className="node-symbol">▦</span><b>users</b><small>3 fields</small></div>
            <ul><li><strong>PK</strong> id <i>UUID</i></li><li>email <i>TEXT</i></li><li>created_at <i>DATE</i></li></ul>
          </button>
          <button type="button" className={"marketing-erd-node node-orders" + (selectedTable === "orders" ? " is-selected" : "")} onClick={() => setSelectedTable("orders")} aria-pressed={selectedTable === "orders"} aria-label="Inspect orders table">
            <div><span className="node-symbol">▦</span><b>orders</b><small>4 fields</small></div>
            <ul><li><strong>PK</strong> id <i>UUID</i></li><li><strong>FK</strong> user_id <i>UUID</i></li><li>total <i>NUMERIC</i></li><li>status <i>TEXT</i></li></ul>
          </button>
          <button type="button" className={"marketing-erd-node node-products" + (selectedTable === "products" ? " is-selected" : "")} onClick={() => setSelectedTable("products")} aria-pressed={selectedTable === "products"} aria-label="Inspect products table">
            <div><span className="node-symbol">▦</span><b>products</b><small>3 fields</small></div>
            <ul><li><strong>PK</strong> id <i>UUID</i></li><li>name <i>TEXT</i></li><li>price <i>NUMERIC</i></li></ul>
          </button>
          <button type="button" className={"marketing-erd-node node-items" + (selectedTable === "order_items" ? " is-selected" : "")} onClick={() => setSelectedTable("order_items")} aria-pressed={selectedTable === "order_items"} aria-label="Inspect order items table">
            <div><span className="node-symbol">▦</span><b>order_items</b><small>4 fields</small></div>
            <ul><li><strong>PK</strong> id <i>UUID</i></li><li><strong>FK</strong> order_id <i>UUID</i></li><li><strong>FK</strong> product_id <i>UUID</i></li><li>quantity <i>INT</i></li></ul>
          </button>
          <div className="marketing-ai-float" aria-live="polite"><span>✳ TABLE INSIGHT</span><b>{insight.title}</b><small>{insight.copy}</small></div>
          <div className="marketing-canvas-legend"><span><i className="legend-blue" /> TABLE</span><span><i className="legend-violet" /> RELATIONSHIP</span><span>DRAG · CONNECT · REVIEW</span></div>
        </div>
      </div>
      <div className="marketing-window-bottom"><span>Illustrative product view · select a table to inspect it</span><span>TABLES 04 <i /> RELATIONSHIPS 03</span></div>
    </div>
  );
}

function AiFlowCard() {
  return (
    <div className="marketing-ai-card">
      <div className="marketing-mini-top"><span><i /> AI PROPOSAL REVIEW</span><b>NOT APPLIED</b></div>
      <div className="marketing-prompt-preview">Design a learning platform with courses, lessons, enrollments, and student progress.</div>
      <div className="marketing-proposal-title"><span>✳</span><div><b>Learning Platform</b><small>Structured schema proposal</small></div><em>REVIEW</em></div>
      <div className="marketing-proposal-table">
        <div><span>▦ students</span><small>5 fields</small></div>
        <div><span>▦ courses</span><small>6 fields</small></div>
        <div><span>▦ enrollments</span><small>4 fields</small></div>
        <div><span>▦ lesson_progress</span><small>5 fields</small></div>
      </div>
      <div className="marketing-review-steps"><span className="active">01 Generate</span><i /><span className="active">02 Review</span><i /><span>03 Apply</span></div>
      <p>Nothing changes in the shared diagram until a member approves the proposal.</p>
    </div>
  );
}

function LocalCloudCard() {
  return (
    <div className="marketing-architecture-card">
      <div className="architecture-route">
        <div className="architecture-box">
          <span>01 · INSTANT</span>
          <b>Browser editor</b>
          <small>No account · Local save</small>
          <div className="architecture-pills"><i>SQL</i><i>PNG</i><i>JSON</i></div>
        </div>
        <div className="architecture-arrows"><span>↔</span><small>Choose your workflow</small></div>
        <div className="architecture-box cloud-box">
          <span>02 · TEAM</span>
          <b>Cloud workspace</b>
          <small>Sign in · Project access</small>
          <div className="architecture-pills"><i>AI</i><i>Yjs</i><i>Roles</i></div>
        </div>
      </div>
      <div className="architecture-foot"><span><i /> LOCAL-FIRST OPTION</span><span>NO FORCED ACCOUNT</span></div>
    </div>
  );
}

export function MarketingLanding() {
  const shellRef = useRef<HTMLElement | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [clientReady, setClientReady] = useState(false);

  useEffect(() => {
    setClientReady(true);
  }, []);

  useEffect(() => {
    const root = shellRef.current;
    if (!root || !("IntersectionObserver" in window)) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    targets.forEach((target) => target.classList.add("reveal-on-scroll"));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -35px 0px" });

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  useEffect(() => {
    let frame = 0;
    const updateProgress = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        setScrollProgress(scrollable > 0 ? Math.min(1, window.scrollY / scrollable) : 0);
      });
    };
    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, []);

  function moveSpotlight(event: PointerEvent<HTMLElement>) {
    if (window.matchMedia("(hover: none)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;
    event.currentTarget.style.setProperty("--pointer-x", x + "%");
    event.currentTarget.style.setProperty("--pointer-y", y + "%");
  }

  return (
    <main ref={shellRef} onPointerMove={moveSpotlight} className="marketing-shell" id="top">
      <div className="marketing-scroll-progress" aria-hidden="true" style={{ transform: "scaleX(" + scrollProgress + ")" }} />
      <div className="marketing-ambient" aria-hidden="true"><i /><i /><i /></div>
      <header className="marketing-nav">
        <Brand />
        <nav className={"marketing-nav-links" + (mobileMenuOpen ? " is-open" : "")} id="marketing-navigation" aria-label="Main navigation">
          <a href="#features" onClick={() => setMobileMenuOpen(false)}>Features</a>
          <a href="#workspace" onClick={() => setMobileMenuOpen(false)}>AI Workspace</a>
          <a href="#integrations" onClick={() => setMobileMenuOpen(false)}>Integrations</a>
          <a href="#engineering" onClick={() => setMobileMenuOpen(false)}>Engineering</a>
          <div className="marketing-mobile-nav-actions">
            <Link href="/workspace" className="marketing-mobile-signin" onClick={() => setMobileMenuOpen(false)}>Sign in</Link>
            <Link href="/workspace" className="marketing-mobile-cta" onClick={() => setMobileMenuOpen(false)}>Launch Workspace <span>↗</span></Link>
          </div>
        </nav>
        <div className="marketing-nav-actions">
          <Link href="/workspace" className="marketing-signin">Sign in</Link>
          <Link href="/workspace" className="marketing-nav-cta">Launch Workspace <span>↗</span></Link>
        </div>
        <button
          type="button"
          className={"marketing-menu-toggle" + (mobileMenuOpen ? " is-open" : "")}
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="marketing-navigation"
          data-client-ready={clientReady ? "true" : "false"}
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          <span /><span /><span />
        </button>
      </header>

      <section className="marketing-hero" data-motion="hero">
        <div className="marketing-hero-copy">
          <div className="marketing-release-pill"><span>✳</span> VISUAL DATABASE DESIGN · AI-ASSISTED WORKSPACE</div>
          <h1>Design database schemas visually.<span>Build with confidence.</span></h1>
          <p className="marketing-hero-lead">From your first table to a reviewed migration. Model relational data, understand the connections, and bring your team into the same schema workspace.</p>
          <div className="marketing-hero-actions">
            <Link href="/workspace" className="marketing-button-primary">Open cloud workspace <span>↗</span></Link>
            <a href="https://erd-craft.vercel.app/editor.html" className="marketing-button-secondary">Try the browser editor <span>→</span></a>
          </div>
          <div className="marketing-hero-note"><span>✓</span> No account for the legacy browser editor <i /> <span>✓</span> Sign-in for cloud projects</div>
        </div>
        <div className="marketing-launch-card">
          <div className="launch-card-head"><div><span className="launch-spark">✳</span><b>Start designing</b></div><span className="launch-label">PICK YOUR WORKFLOW</span></div>
          <Link href="/workspace" className="launch-option">
            <span className="launch-option-icon cloud-icon">⌘</span>
            <span><b>Cloud workspace</b><small>AI proposals · Shared projects · Live collaboration</small></span>
            <strong>↗</strong>
          </Link>
          <a href="https://erd-craft.vercel.app/editor.html" className="launch-option">
            <span className="launch-option-icon local-icon">⌁</span>
            <span><b>Browser editor</b><small>Start instantly · Local autosave · SQL / PNG / JSON</small></span>
            <strong>↗</strong>
          </a>
          <div className="launch-card-foot"><span><i /> TWO WAYS TO MODEL</span><span>YOU CHOOSE</span></div>
        </div>
      </section>

      <section className="marketing-proof-strip" aria-label="Technology and formats" data-reveal>
        <span className="proof-caption">BUILT AROUND YOUR DATABASE WORKFLOW</span>
        <div>{editorFormats.map((format) => <b key={format}>{format}</b>)}</div>
      </section>

      <section className="marketing-preview-section" id="workspace" data-reveal>
        <div className="marketing-preview-heading">
          <div><span className="marketing-kicker">A SCHEMA, TWO WAYS TO SEE IT</span><h2>Make the structure<br />impossible to miss.</h2></div>
          <p>Read the model as code. Explore it as a diagram. Keep relationships and key mappings visible while your design evolves.</p>
        </div>
        <ProductPreview />
        <div className="marketing-preview-caption"><span><i /> VISUAL MODELING</span><span><i /> RELATIONSHIP MAPPING</span><span><i /> SQL-AWARE WORKFLOW</span></div>
      </section>

      <section className="marketing-feature-section" id="features" data-reveal>
        <SectionHeading eyebrow="CAPABILITIES / BUILT FOR REAL SCHEMA WORK" title="Engineered for modern engineering teams" copy="A focused set of tools to design, review, and collaborate — with clear boundaries around what each workflow actually does." />
        <div className="marketing-feature-grid">
          {capabilities.map((item) => (
            <article className="marketing-feature-card" key={item.number}>
              <div className="feature-card-top"><span className="feature-icon">{item.icon}</span><small>{item.number}</small></div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
              <div className="feature-card-tag">{item.tag}</div>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-deepdive-section">
        <div className="marketing-deepdive-row" data-reveal>
          <div className="marketing-deepdive-copy">
            <span className="marketing-kicker">DEEP DIVE / AI-ASSISTED MODELING</span>
            <h2>From a rough brief to a schema you can review.</h2>
            <p>Describe the product, generate a structured proposal on the server, then inspect the tables, fields, and relationships before applying it to your shared canvas.</p>
            <ul className="marketing-check-list">
              <li><span>✓</span> Server-side OpenAI integration</li>
              <li><span>✓</span> Structured output validated with Zod</li>
              <li><span>✓</span> Explicit approval before replacing the diagram</li>
            </ul>
            <Link href="/workspace" className="marketing-text-link">Explore the cloud workspace <span>→</span></Link>
          </div>
          <AiFlowCard />
        </div>
        <div className="marketing-deepdive-row reverse" data-reveal>
          <LocalCloudCard />
          <div className="marketing-deepdive-copy">
            <span className="marketing-kicker">DEEP DIVE / WORK YOUR WAY</span>
            <h2>Zero-friction start. Cloud when you need a team.</h2>
            <p>Open the standalone browser editor without creating an account. When a project needs shared ownership, invitations, roles, AI proposals, and durable collaboration, move to the authenticated workspace.</p>
            <ul className="marketing-check-list">
              <li><span>✓</span> Local browser editing and autosave</li>
              <li><span>✓</span> Private cloud projects with access roles</li>
              <li><span>✓</span> Live shared documents with Yjs</li>
            </ul>
            <a href="https://erd-craft.vercel.app/editor.html" className="marketing-text-link">Open the no-account editor <span>→</span></a>
          </div>
        </div>
      </section>

      <section className="marketing-integrations" id="integrations" data-reveal>
        <div className="marketing-integrations-inner">
          <div>
            <span className="marketing-kicker">INTEGRATIONS & DEVELOPMENT STACK</span>
            <h2>Fits the way you already build.</h2>
            <p>Use the browser editor for multi-dialect DDL output, or the modern platform for authenticated projects, AI-assisted modeling, and collaborative schema work.</p>
            <div className="marketing-stack-badges">{platformStack.map((item) => <span key={item}>{item}</span>)}</div>
          </div>
          <div className="marketing-code-window">
            <div className="code-window-head"><span><i /><i /><i /></span><b>schema.prisma</b><small>EXAMPLE</small></div>
            <pre><code><span className="code-comment">// A simple relational model</span>{"\n"}<span className="code-keyword">model</span> <span className="code-model">User</span> {"{"}{"\n"}  id        <span className="code-type">String</span> @id @default(uuid()){"\n"}  email     <span className="code-type">String</span> @unique{"\n"}  orders    <span className="code-type">Order[]</span>{"\n"}{"}"}{"\n\n"}<span className="code-keyword">model</span> <span className="code-model">Order</span> {"{"}{"\n"}  id        <span className="code-type">String</span> @id @default(uuid()){"\n"}  userId    <span className="code-type">String</span>{"\n"}  user      <span className="code-type">User</span> @relation(fields: [userId], references: [id]){"\n"}{"}"}</code></pre>
            <div className="code-window-foot"><span>RELATIONAL STRUCTURE</span><span>USER ↔ ORDER</span></div>
          </div>
        </div>
      </section>

      <section className="marketing-engineering" id="engineering" data-reveal>
        <SectionHeading eyebrow="ENGINEERING / TRUST BY DESIGN" title="Useful tools. Honest boundaries." copy="Schema tooling should make changes easier to understand — not hide the risks or imply work has happened when it has not." />
        <div className="marketing-engineering-grid">
          <article><span className="engineering-icon">⌑</span><b>Private by project</b><p>Authenticated project access is enforced through Supabase membership policies and server-side checks.</p></article>
          <article><span className="engineering-icon">◈</span><b>Review before apply</b><p>AI produces a proposal for a human to approve. It does not execute SQL or silently replace your model.</p></article>
          <article><span className="engineering-icon">⌁</span><b>No fake safety score</b><p>Migration review is a static PostgreSQL DDL check. Unsupported and data-dependent risks still require engineering review.</p></article>
        </div>
      </section>

      <section className="marketing-cta-section" data-reveal>
        <div className="marketing-cta-glow" />
        <span className="marketing-kicker">YOUR NEXT SCHEMA STARTS HERE</span>
        <h2>Ready to craft a clearer data model?</h2>
        <p>Start in the browser, or create a cloud project when you're ready to collaborate.</p>
        <div className="marketing-hero-actions">
          <a href="https://erd-craft.vercel.app/editor.html" className="marketing-button-secondary">Open browser editor <span>↗</span></a>
          <Link href="/workspace" className="marketing-button-primary">Launch cloud workspace <span>↗</span></Link>
        </div>
      </section>

      <footer className="marketing-footer">
        <div className="marketing-footer-brand">
          <Brand compact />
          <p>Visual database design for people who care about the shape of their systems.</p>
          <span>DESIGN · REVIEW · COLLABORATE</span>
        </div>
        <div className="marketing-footer-column"><b>PRODUCT</b><a href="#features">Capabilities</a><a href="#workspace">Workspace preview</a><Link href="/workspace">Cloud workspace</Link><a href="https://erd-craft.vercel.app/editor.html">Browser editor</a></div>
        <div className="marketing-footer-column"><b>RESOURCES</b><a href="https://github.com/yehia-official/ERD-Craft#readme">Documentation</a><a href="https://github.com/yehia-official/ERD-Craft/blob/main/docs/use-cases.md">Use cases</a><a href="https://github.com/yehia-official/ERD-Craft/blob/main/docs/schema-change-review.md">Migration review</a></div>
        <div className="marketing-footer-column"><b>DEVELOPMENT</b><a href="https://github.com/yehia-official/ERD-Craft">GitHub repository</a><a href="https://github.com/yehia-official/ERD-Craft/blob/main/CONTRIBUTING.md">Contributing</a><a href="https://github.com/yehia-official/ERD-Craft/blob/main/SECURITY.md">Security</a></div>
      </footer>
      <div className="marketing-legal"><span>© {new Date().getFullYear()} ERD Craft. Built for thoughtful database design.</span><a href="#top">Back to top ↑</a></div>
    </main>
  );
}
