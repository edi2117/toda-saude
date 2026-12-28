"use client";

import { useEffect, useRef, useState } from "react";
import "./landing-lume.css";
import { home } from "./textos";

type Props = {
  comSessao: boolean;
  saidaPendente: boolean;
  acaoTexto: string;
  acaoHref: string;
};

type ModalId = "registro" | "simulador" | "ajuda" | "demo";

type Relato = {
  texto: string;
  iniciais: string;
  nome: string;
  unidade: string;
  cor: string;
};

const RELATOS: Relato[] = [
  {
    texto:
      "Quando a paciente chega para o pré-natal, já vejo o que a enfermagem registrou na visita anterior sem procurar em três telas.",
    iniciais: "AM",
    nome: "Dra. Ana Martins",
    unidade: "Medicina de Família · UBS Esperança",
    cor: "#99f6e4",
  },
  {
    texto:
      "O copiloto da enfermagem destaca caderneta, pé diabético e rastreamento pendente logo que abro a ficha da fila.",
    iniciais: "RL",
    nome: "Rafael Lima",
    unidade: "Enfermagem APS · UBS Jardim Norte",
    cor: "#bae6fd",
  },
  {
    texto:
      "No serviço social, consigo alinhar CadÚnico e rede de apoio na mesma linha do tempo que o médico acompanha na consulta.",
    iniciais: "CM",
    nome: "Camila Mota",
    unidade: "Serviço Social · Equipe Multi",
    cor: "#a7f3d0",
  },
  {
    texto:
      "Na busca ativa, a etiqueta de Promoção ou Prevenção ajuda a priorizar quem precisa de retorno ainda nesta semana.",
    iniciais: "IR",
    nome: "Iara Reis",
    unidade: "Coordenação de Microárea · APS",
    cor: "#cbd5e1",
  },
];

const BARRAS = [
  { dia: "S", altura: 38 },
  { dia: "T", altura: 54 },
  { dia: "Q", altura: 46 },
  { dia: "Q", altura: 68 },
  { dia: "S", altura: 60 },
  { dia: "S", altura: 84 },
  { dia: "D", altura: 100 },
];

const LINHAS_CUIDADO = [
  "✦ Puericultura",
  "✿ Pré-natal",
  "✳ Hipertensão",
  "◒ Diabetes",
  "◈ Saúde da mulher",
  "❋ Busca ativa",
];

const ICONES_PAPEL = ["✿", "✦", "◒"];
const CLASSES_PAPEL = ["card-one", "card-two", "card-three"];

const EXEMPLO_REGISTRO = `{
  "evento": "conduta.registrada",
  "linha_cuidado": "hipertensao_aps",
  "oficio": "medicina",
  "classificacao": "sadio",
  "destino": "linha_do_tempo"
}`;

function bound(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}
function ramp(n: number, start: number, end: number) {
  return bound((n - start) / (end - start));
}
function ease(n: number) {
  return n * n * (3 - 2 * n);
}
function phase(n: number, start: number, end: number) {
  return ease(ramp(n, start, end));
}

function splitWords(el: HTMLElement) {
  if (el.dataset.splitDone === "1") return;
  el.dataset.splitDone = "1";
  let i = 0;
  const walk = (node: Node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        (child.textContent ?? "").split(/(\s+)/).forEach((token) => {
          if (!token) return;
          if (/^\s+$/.test(token)) {
            frag.append(" ");
            return;
          }
          const wrap = document.createElement("span");
          const inner = document.createElement("span");
          wrap.className = "w";
          inner.textContent = token;
          inner.style.setProperty("--i", String(i++));
          wrap.append(inner);
          frag.append(wrap);
        });
        child.parentNode?.replaceChild(frag, child);
      } else if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName !== "BR") {
        walk(child);
      }
    });
  };
  walk(el);
  el.classList.add("split");
}

export function LandingLume({ comSessao, saidaPendente, acaoTexto, acaoHref }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const quoteRef = useRef<HTMLDivElement>(null);
  const retornoFocoRef = useRef<HTMLElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const [relatoAtual, setRelatoAtual] = useState(0);
  const [modal, setModal] = useState<ModalId | null>(null);
  const [copiadoApi, setCopiadoApi] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [pacientesPainel, setPacientesPainel] = useState(2400);
  const [taxaMonitorados, setTaxaMonitorados] = useState(0.28);

  const touchStartX = useRef(0);

  function avisar(texto: string) {
    setFeedback(texto);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(""), 2600);
  }

  function abrirModal(id: ModalId) {
    setCopiadoApi(false);
    if (!dialogRef.current?.open) {
      retornoFocoRef.current = document.activeElement as HTMLElement | null;
    }
    setModal(id);
  }

  function fecharModal() {
    dialogRef.current?.close();
    setModal(null);
  }

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (modal) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [modal]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const $ = <T extends HTMLElement>(sel: string, parent: ParentNode = root) =>
      parent.querySelector<T>(sel);
    const $$ = <T extends HTMLElement>(sel: string, parent: ParentNode = root) =>
      Array.from(parent.querySelectorAll<T>(sel));

    const stage = $(".stage");
    const journey = $(".journey");
    const device = $(".device");
    const products = $(".products");
    const productStage = $(".product-stage");
    const deal = $(".deal");
    const statement = $(".statement");
    const statementStage = $(".statement-stage");
    const line = $(".statement-line");
    const mark = $(".brand-mark");
    const barsEl = $(".bars");
    const paperEl = $(".paper");
    const blackoutEl = $(".blackout");
    const toolsEl = $(".scene-tools");
    const salesEl = $("#sales-value");
    const receiptEl = $(".download");
    const pricingEl = $(".statement-stage .pricing");

    if (
      !stage ||
      !journey ||
      !device ||
      !products ||
      !productStage ||
      !deal ||
      !statement ||
      !statementStage ||
      !line ||
      !mark ||
      !barsEl ||
      !paperEl ||
      !blackoutEl ||
      !toolsEl ||
      !salesEl ||
      !receiptEl ||
      !pricingEl
    ) {
      return;
    }

    const screens = [
      $(".wallet"),
      $(".overview"),
      $(".invoice"),
    ].filter(Boolean) as HTMLElement[];
    const notices = $$(".toast");
    const bankCards = $$(".bank");
    const dealCards = $$(".product-card");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const integer = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

    let reducedStep = 0;
    let pending = false;
    let driftPending = false;
    let personalScale = 1;
    let rafId = 0;
    let driftRafId = 0;

    const metrics = {
      h: 0,
      w: 0,
      start: 0,
      journeyLength: 0,
      phoneHeight: 0,
      productStart: 0,
      productLength: 0,
      statementStart: 0,
      statementLength: 0,
      markCenter: 0,
      spread: 0,
    };

    const setScreen = (index: number, opacity: number, y: number) => {
      const screen = screens[index];
      if (!screen) return;
      screen.style.opacity = String(opacity);
      screen.style.transform = `translateY(${y}em)`;
      screen.setAttribute("aria-hidden", String(opacity < 0.5));
    };

    const notice = (i: number, p: number, a: number, b: number, x: number, flip = false) => {
      const el = notices[i];
      if (!el) return;
      const vis = phase(p, a, a + 0.038) * (1 - phase(p, b - 0.035, b));
      el.style.opacity = String(vis);
      el.style.transform = `translate(calc(-50% + ${x + (flip ? 12 : -12) * (1 - vis)}px), ${(1 - vis) * 9}px) scale(${0.92 + 0.08 * vis})`;
    };

    const drawCta = (p: number) => {
      const base = ramp(p, 0.72, 0.95);
      pricingEl.classList.toggle("on", base > 0.6);
      Array.from(pricingEl.children).forEach((child, i) => {
        const el = child as HTMLElement;
        const v = ease(ramp(base, i * 0.2, i * 0.2 + 0.55));
        el.style.opacity = String(v);
        el.style.transform =
          `translateY(${((1 - v) * 44).toFixed(1)}px)` +
          (i === 0 ? ` scale(${(0.5 + 0.5 * v).toFixed(3)})` : "");
      });
    };

    const drawPhone = (p: number, entrance: number, y: number) => {
      const { w, h } = metrics;
      const move = reduced.matches ? 0 : phase(p, 0.12, 0.55);
      const closing = reduced.matches ? 0 : phase(p, 0.84, 0.99);
      const centerScale = 1 + move * (w < 600 ? 0.25 : 0.56) + closing * 3.8;
      stage.style.setProperty("--scene-scale", String(centerScale));
      const phoneTop = (h - metrics.phoneHeight) / 2;
      const startTop = Math.min(phoneTop, 54);
      stage.style.setProperty("--rig-lift", `${(startTop - phoneTop) * (1 - entrance)}px`);
      stage.style.setProperty(
        "--board-top",
        `${(startTop + Math.min(90, w * 0.16)) * (1 - entrance)}px`,
      );
      stage.style.setProperty("--board-gap", `${(w < 520 ? 8 : 16) * (1 - entrance)}px`);
      stage.style.setProperty("--board-radius", `${28 * (1 - entrance)}px`);
      stage.style.setProperty("--art-scale", String(1 + move * 0.1 + closing * 0.15));

      const chart = phase(p, 0.26, 0.33);
      const invoice = phase(p, 0.62, 0.69);
      setScreen(0, 1 - chart, -3.4 * chart);
      setScreen(1, chart * (1 - invoice), (1 - chart) * 3 - invoice * 3);
      setScreen(2, invoice, (1 - invoice) * 4.5);

      const fold = phase(p, 0.12, 0.29);
      bankCards.forEach((card, i) => {
        card.style.transform = `translateY(${-i * 0.95 * fold}em)`;
      });

      const rise = ramp(p, 0.32, 0.61);
      barsEl.style.setProperty("--bar-rise", String(0.28 + rise * 0.72));
      salesEl.textContent = integer.format(Math.round(92 + 56 * rise));
      paperEl.style.transform = `translateY(${(1 - phase(p, 0.64, 0.75)) * 3}em) rotate(${(1 - invoice) * -6}deg)`;
      receiptEl.tabIndex = invoice > 0.9 && closing < 0.1 ? 0 : -1;

      const offset = Math.min(w * 0.24, 195);
      notice(0, p, 0.075, 0.265, -offset);
      notice(1, p, 0.335, 0.585, offset, true);
      notice(2, p, 0.665, 0.84, -offset * 0.84);
      blackoutEl.style.opacity = String(closing);

      const active =
        y >= metrics.start - h * 0.12 &&
        y < metrics.start + Math.max(0, metrics.journeyLength) + h * 0.2;
      toolsEl.classList.toggle("show", active && closing < 0.35);

      if (reduced.matches) {
        $$(".scene-steps button").forEach((b, i) =>
          b.setAttribute("aria-pressed", String(i === (invoice > 0.5 ? 2 : chart > 0.5 ? 1 : 0))),
        );
      }
    };

    const drawCards = (p: number) => {
      const spread = Math.min(metrics.spread * 0.85, metrics.w * 0.26);
      const compact = metrics.w < 650;
      const a = phase(p, 0.09, 0.48);
      const b = phase(p, 0.49, 0.91);
      const poses = [
        {
          x: (-(compact ? 28 : spread) * (a + b)) / 2,
          y: (compact ? -33 : 9) * b,
          r: -5 - 5 * b,
          o: 1,
        },
        {
          x: (1 - a) * metrics.w * 0.58,
          y: (1 - a) * 100,
          r: (1 - a) * 21 + 2 * a,
          o: ramp(p, 0.09, 0.2),
        },
        {
          x: (1 - b) * metrics.w * 0.6 + b * (compact ? 24 : spread),
          y: (1 - b) * 95 + (compact ? 36 : 10) * b,
          r: (1 - b) * 23 + b * 8,
          o: ramp(p, 0.49, 0.61),
        },
      ];
      poses.forEach(({ x, y, r, o }, i) => {
        const card = dealCards[i];
        if (!card) return;
        card.style.setProperty("--x", `${x}px`);
        card.style.setProperty("--y", `${y}px`);
        card.style.setProperty("--r", `${r}deg`);
        card.style.setProperty("--o", String(o));
      });
    };

    const render = () => {
      pending = false;
      const y = window.scrollY;
      if (!metrics.h) return;
      const progress = (start: number, len: number) => bound((y - start) / Math.max(1, len));

      if (y < metrics.start + metrics.journeyLength + metrics.h + 30) {
        const entrance = phase(y, 0, Math.max(1, metrics.start));
        drawPhone(
          reduced.matches ? reducedStep : progress(metrics.start, metrics.journeyLength),
          entrance,
          y,
        );
      }

      if (
        !reduced.matches &&
        y > metrics.productStart - metrics.h &&
        y < metrics.productStart + metrics.productLength + metrics.h
      ) {
        drawCards(progress(metrics.productStart, metrics.productLength));
      }

      if (
        !reduced.matches &&
        y > metrics.statementStart - metrics.h &&
        y < metrics.statementStart + metrics.statementLength + metrics.h
      ) {
        const p = progress(metrics.statementStart, metrics.statementLength);
        const start = metrics.w * 0.28;
        const finish = metrics.w / 2 - metrics.markCenter;
        line.style.transform = `translateX(${start + (finish - start) * phase(p, 0, 0.56)}px)`;
        statement.style.setProperty(
          "--flood",
          `${Math.hypot(metrics.w, metrics.h) * 0.56 * phase(p, 0.56, 0.76)}px`,
        );
        drawCta(p);
      }
    };

    const schedule = () => {
      if (!pending) {
        pending = true;
        rafId = window.requestAnimationFrame(render);
      }
    };

    const measure = () => {
      const top = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY;
      metrics.h = stage.clientHeight;
      metrics.w = stage.clientWidth;
      metrics.start = top(journey);
      metrics.journeyLength = journey.offsetHeight - stage.offsetHeight;
      metrics.phoneHeight = device.offsetHeight;
      metrics.productStart = top(products);
      metrics.productLength = products.offsetHeight - productStage.offsetHeight;
      metrics.statementStart = top(statement);
      metrics.statementLength = statement.offsetHeight - statementStage.offsetHeight;
      metrics.markCenter = mark.offsetLeft + mark.offsetWidth / 2;
      metrics.spread = deal.offsetWidth;
      schedule();
    };

    // Reduced-motion step selector
    const stepButtons = $$<HTMLButtonElement>(".scene-steps button");
    const stepHandlers = stepButtons.map((btn, index) => {
      const fn = () => {
        reducedStep = [0, 0.5, 0.79][index] ?? 0;
        schedule();
      };
      btn.addEventListener("click", fn);
      return [btn, fn] as const;
    });

    // Zoom controls
    const zoomResetBtn = $<HTMLButtonElement>('[data-zoom="reset"]');
    const zoomOutBtn = $<HTMLButtonElement>('[data-zoom="out"]');
    const zoomInBtn = $<HTMLButtonElement>('[data-zoom="in"]');

    const zoomTo = (value: number, origin?: { x: number; y: number }) => {
      personalScale = bound(value, 0.8, 2.5);
      stage.style.setProperty("--user-scale", String(personalScale));
      if (origin) {
        const rect = stage.getBoundingClientRect();
        stage.style.setProperty(
          "--origin-x",
          `${bound((origin.x - rect.left) / Math.max(1, rect.width)) * 100}%`,
        );
        stage.style.setProperty(
          "--origin-y",
          `${bound((origin.y - rect.top) / Math.max(1, rect.height)) * 100}%`,
        );
      }
      if (zoomResetBtn) zoomResetBtn.textContent = `${Math.round(personalScale * 100)}%`;
      if (zoomOutBtn) zoomOutBtn.disabled = personalScale <= 0.8;
      if (zoomInBtn) zoomInBtn.disabled = personalScale >= 2.5;
    };

    const zoomBtns = $$<HTMLButtonElement>("[data-zoom]");
    const zoomHandlers = zoomBtns.map((btn) => {
      const fn = () => {
        const step = btn.dataset.zoom;
        zoomTo(step === "reset" ? 1 : personalScale + (step === "in" ? 0.2 : -0.2), {
          x: metrics.w / 2,
          y: stage.getBoundingClientRect().top + metrics.h / 2,
        });
      };
      btn.addEventListener("click", fn);
      return [btn, fn] as const;
    });

    let pinch: { dist: number; origin: { x: number; y: number }; scale: number } | null = null;
    const touchPair = (touches: TouchList) => {
      const a = touches[0]!;
      const b = touches[1]!;
      return {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        origin: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
      };
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        event.preventDefault();
        pinch = { ...touchPair(event.touches), scale: personalScale };
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      if (pinch && event.touches.length === 2) {
        event.preventDefault();
        zoomTo(
          (pinch.scale * touchPair(event.touches).dist) / Math.max(1, pinch.dist),
          pinch.origin,
        );
      }
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) {
        event.preventDefault();
        zoomTo(personalScale * Math.exp(-event.deltaY * 0.01), {
          x: event.clientX,
          y: event.clientY,
        });
      }
    };

    stage.addEventListener("touchstart", onTouchStart, { passive: false });
    stage.addEventListener("touchmove", onTouchMove, { passive: false });
    stage.addEventListener("touchend", onTouchEnd, { passive: true });
    stage.addEventListener("touchcancel", onTouchEnd, { passive: true });
    stage.addEventListener("wheel", onWheel, { passive: false });

    // Word splits & rise delays
    $$(
      ".intro h1, .about h2, .product-stage > h2, .dev-copy h2, .footer-grid h2",
    ).forEach(splitWords);
    const introH1 = $(".intro h1");
    if (introH1) introH1.style.setProperty("--base", "0.15s");

    const riseConfig: [string, number][] = [
      [".intro .eyebrow", 0],
      [".intro p", 0.55],
      [".intro .actions", 0.7],
      [".product-stage > .eyebrow", 0],
      [".client-label", 0],
      [".quote-wrap", 0.15],
      [".footer-grid nav", 0.2],
      [".about .eyebrow", 0],
      [".about-note", 0.35],
      [".developers .split-label", 0],
      [".dev-copy > p", 0.3],
      [".dev-copy .actions", 0.45],
    ];
    riseConfig.forEach(([sel, d]) => {
      $$(sel).forEach((el) => {
        el.classList.add("rise");
        el.style.setProperty("--d", `${d}s`);
      });
    });

    $$(".event-card .ln").forEach((el, i) => el.style.setProperty("--i", String(i)));

    const revealTargets = $$(".split, .rise, .dev-visual");
    const frameSpy = $(".terminal-frame");
    const aboutNote = $(".about-note");
    const observers: IntersectionObserver[] = [];

    if (!reduced.matches && "IntersectionObserver" in window) {
      if (frameSpy && aboutNote) {
        const spy = new IntersectionObserver(
          (entries) => {
            if (entries[0]?.isIntersecting) {
              frameSpy.classList.add("in");
              spy.disconnect();
            }
          },
          { rootMargin: "0px 0px -30% 0px" },
        );
        spy.observe(aboutNote);
        observers.push(spy);
      }
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.2 },
      );
      revealTargets.forEach((el) => io.observe(el));
      observers.push(io);
    } else {
      frameSpy?.classList.add("in");
      revealTargets.forEach((el) => el.classList.add("in"));
    }

    // Parallax drift
    const driftPairs = [
      [$(".about .terminal"), $(".terminal-frame")],
      [$(".keys-frame img"), $(".keys-frame")],
    ].filter(([img, box]) => Boolean(img && box)) as [HTMLElement, HTMLElement][];

    const driftFrame = () => {
      driftPending = false;
      if (reduced.matches) return;
      const vh = window.innerHeight;
      driftPairs.forEach(([img, box]) => {
        const r = box.getBoundingClientRect();
        if (r.bottom < -50 || r.top > vh + 50) return;
        const p = bound((r.top + r.height / 2 - vh / 2) / vh, -0.7, 0.7);
        img.style.translate = `0 ${(p * -6).toFixed(2)}%`;
      });
    };

    const onScroll = () => {
      schedule();
      if (!driftPending) {
        driftPending = true;
        driftRafId = window.requestAnimationFrame(driftFrame);
      }
    };

    const onAnchorClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href")?.slice(1) ?? "";
      if (!id || id === "inicio") {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: reduced.matches ? "auto" : "smooth" });
        return;
      }
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth" });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
    reduced.addEventListener("change", measure);
    root.addEventListener("click", onAnchorClick);

    const resizeObserver =
      "ResizeObserver" in window ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(root);

    document.fonts?.ready.then(measure);
    measure();
    driftFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.cancelAnimationFrame(driftRafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      reduced.removeEventListener("change", measure);
      root.removeEventListener("click", onAnchorClick);
      resizeObserver?.disconnect();
      observers.forEach((o) => o.disconnect());
      stepHandlers.forEach(([btn, fn]) => btn.removeEventListener("click", fn));
      zoomHandlers.forEach(([btn, fn]) => btn.removeEventListener("click", fn));
      stage.removeEventListener("touchstart", onTouchStart);
      stage.removeEventListener("touchmove", onTouchMove);
      stage.removeEventListener("touchend", onTouchEnd);
      stage.removeEventListener("touchcancel", onTouchEnd);
      stage.removeEventListener("wheel", onWheel);
    };
  }, []);

  function mostrarRelato(index: number) {
    const proximo = (index + RELATOS.length) % RELATOS.length;
    setRelatoAtual(proximo);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && quoteRef.current?.animate) {
      quoteRef.current.animate(
        [
          { opacity: 0.35, transform: "translateY(5px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 230 },
      );
    }
  }

  async function copiar(texto: string, modo: "api" | "link") {
    try {
      await navigator.clipboard.writeText(texto);
      if (modo === "api") setCopiadoApi(true);
      else avisar("Link copiado.");
    } catch {
      avisar("Não foi possível copiar automaticamente.");
    }
  }

  const relato = RELATOS[relatoAtual]!;
  const monitorados = Math.round(pacientesPainel * taxaMonitorados);
  const promocao = Math.max(0, pacientesPainel - monitorados);
  const visitasMes = Math.round(monitorados * 0.45);
  const consultasSemana = Math.max(1, Math.round((monitorados * 0.25 + promocao * 0.04) / 4));

  return (
    <div className="lume-home" id="inicio" ref={rootRef}>
      <a className="skip" href="#papeis">
        Pular animação
      </a>

      <main>
        {saidaPendente ? (
          <p className="demo-faixa saida-aviso" role="status">
            {home.saidaPendente}
          </p>
        ) : null}

        <header className="mast">
          <a href="#inicio" className="brand" aria-label="Toda Saúde Atendimento, início">
            <i className="symbol" aria-hidden="true" />
            <span>Toda Saúde</span>
            <small>Atendimento</small>
          </a>
          <a className="nav-action" href={acaoHref}>
            {comSessao ? "Minha estação" : "Acessar"}
          </a>
        </header>

        <section className="intro" aria-labelledby="titulo">
          <div className="eyebrow">{home.kicker}</div>
          <h1 id="titulo">
            Estação de Atendimento
            <br />
            <span className="accent">da UBS</span>
          </h1>
          <p>{home.lead}</p>
          <div className="actions">
            <a className="btn primary" href={acaoHref}>
              {acaoTexto} <i className="play" aria-hidden="true" />
            </a>
            <a className="btn secondary" href="#experiencia">
              Ver a estação em ação
            </a>
          </div>
        </section>

        <section
          className="journey"
          id="experiencia"
          aria-label="Demonstração da estação. Role para acompanhar a fila do dia, o copiloto clínico e a conduta salva."
        >
          <div className="stage">
            <div className="board" aria-hidden="true">
              <div className="art">
                <img src="/lume/cartoes-clinicos.svg" alt="" />
                <img src="/lume/grade-ubs.svg" alt="" />
                <img src="/lume/territorio.svg" alt="" />
              </div>
            </div>

            <div className="rig">
              <div className="device">
                <div className="glass">
                  <div className="status" aria-hidden="true">
                    <b>9:41</b>
                    <i />
                    <span className="radio-icons">
                      <u />
                      <s />
                      <em />
                    </span>
                  </div>

                  {/* Tela 1: Fila do dia */}
                  <div className="app-screen wallet">
                    <div className="greeting">
                      <i className="avatar">AM</i>
                      <div>
                        <small>UBS Esperança · Medicina</small>
                        <b>Dra. Ana Martins</b>
                      </div>
                      <span className="bell" aria-hidden="true" />
                    </div>
                    <div className="wallet-total">
                      <small>Fila do dia</small>
                      <strong>
                        4 pacientes <em>· APS</em>
                      </strong>
                    </div>
                    <div className="bank-stack">
                      <div className="bank b1">
                        <div className="bank-name">
                          <i>✳</i>Lucas Pereira · Puericultura
                        </div>
                        <span className="bank-big">Promoção</span>
                      </div>
                      <div className="bank b2">
                        <div className="bank-name">
                          <i>✿</i>Mariana Costa · Pré-natal
                        </div>
                        <span className="bank-big">Monitorado</span>
                      </div>
                      <div className="bank b3">
                        <div className="bank-name">
                          <i>✦</i>Carlos Eduardo · Hipertensão
                        </div>
                        <span className="bank-big">Prevenção</span>
                      </div>
                      <div className="bank b4">
                        <div className="bank-name">
                          <i>◒</i>Helena Souza · Saúde da mulher
                        </div>
                        <div className="bank-detail">
                          <span>
                            Promoção<b>2</b>
                          </span>
                          <span>
                            Prevenção<b>2</b>
                          </span>
                          <span>
                            Prontuário<b>Único</b>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tela 2: Copiloto clínico e cuidado semanal */}
                  <div className="app-screen overview" aria-hidden="true">
                    <div className="appbar">
                      <span>‹</span>
                      <b>Copiloto APS</b>
                      <span>···</span>
                    </div>
                    <p className="mini-label">Atendimentos na semana</p>
                    <div className="sales-total">
                      <strong id="sales-value">92</strong>
                      <em>consultas</em>
                    </div>
                    <div className="bars" aria-hidden="true">
                      {BARRAS.map((b, idx) => (
                        <div
                          className="bar"
                          key={`${b.dia}-${idx}`}
                          style={{ ["--height" as string]: `${b.altura}%` }}
                        >
                          <i />
                          <span>{b.dia}</span>
                        </div>
                      ))}
                    </div>
                    <div className="income">
                      <div className="bank-name">
                        <i>◒</i> Cobertura da microárea
                      </div>
                      <div className="income-main">
                        86% <b>↗</b>
                        <small>Linhas de cuidado ativas</small>
                      </div>
                      <div className="income-foot">
                        <span>
                          Promoção<b>94</b>
                        </span>
                        <span>
                          Prevenção<b>54</b>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tela 3: Conduta registrada */}
                  <div className="app-screen invoice" aria-hidden="true">
                    <div className="appbar">
                      <span>‹</span>
                      <b>Linha do tempo</b>
                      <span>···</span>
                    </div>
                    <p className="mini-label">Última conduta</p>
                    <strong className="phone-heading">Conduta salva.</strong>
                    <div className="paper">
                      <div className="paper-top">
                        <i className="symbol" />
                        <span>EVOLUÇÃO</span>
                      </div>
                      <small>Carlos Eduardo Silva</small>
                      <strong>Perfil sadio</strong>
                      <span className="paid">✓ Promoção</span>
                      <hr />
                      <div>
                        <span>Ofício</span>
                        <b>Médico de família</b>
                      </div>
                      <div>
                        <span>Conduta</span>
                        <b>Reclassificação</b>
                      </div>
                      <div>
                        <span>CNS</span>
                        <b>708.1104…</b>
                      </div>
                    </div>
                    <a className="download" href={acaoHref} tabIndex={-1}>
                      {comSessao ? "Ir para a estação" : "Acessar a estação"} <span>→</span>
                    </a>
                  </div>

                  <i className="gesture-line" aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="toast t1" aria-hidden="true">
              <i>✓</i>
              <span>
                <b>Triagem atualizada</b>
                <small>Mariana Costa · agora</small>
              </span>
              <strong>PA 118/76</strong>
            </div>
            <div className="toast t2" aria-hidden="true">
              <i>✦</i>
              <span>
                <b>Alerta do Copiloto</b>
                <small>Enfermagem APS · Pré-natal</small>
              </span>
              <strong>2 pendências</strong>
            </div>
            <div className="toast t3" aria-hidden="true">
              <i>▤</i>
              <span>
                <b>Linha do tempo</b>
                <small>Evolução visível para toda a equipe</small>
              </span>
            </div>

            <div className="scene-steps" aria-label="Telas da demonstração">
              <button type="button" aria-pressed="true">
                Fila
              </button>
              <button type="button" aria-pressed="false">
                Copiloto
              </button>
              <button type="button" aria-pressed="false">
                Conduta
              </button>
            </div>

            <div className="scene-tools">
              <button type="button" data-zoom="out" aria-label="Reduzir zoom do celular">
                −
              </button>
              <button type="button" data-zoom="reset" aria-label="Redefinir zoom do celular">
                100%
              </button>
              <button type="button" data-zoom="in" aria-label="Ampliar celular">
                +
              </button>
            </div>

            <div className="blackout" aria-hidden="true" />
          </div>
        </section>

        <section className="about block" id="sobre">
          <div className="about-lead">
            <div className="eyebrow">O cuidado na UBS</div>
            <h2>
              A equipe inteira acompanha a mesma pessoa. O roteiro da consulta muda com o ofício,
              sem perder o fio da história.
            </h2>
          </div>
          <div className="terminal-frame">
            <img
              className="terminal"
              src="/lume/estacao-ubs.svg"
              alt="Painel clínico da estação de atendimento com fila do dia, sinais vitais e linha do tempo compartilhada"
              loading="lazy"
            />
          </div>
          <div className="about-note">
            <div className="note-label">
              <span className="tokens" aria-hidden="true">
                <i>✳</i>
                <i>◒</i>
                <i>✦</i>
              </span>
              Na rotina da unidade
            </div>
            <p>
              Medicina, Enfermagem APS e Serviço Social enxergam a mesma linha do tempo clínica. O
              copiloto filtra alertas pelo ciclo de vida e pelo papel de quem atende naquele
              momento.
            </p>
            <a className="btn light" href="#papeis">
              Ver os papéis da equipe <i className="play" aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="products" id="papeis" aria-labelledby="papeis-title">
          <div className="product-stage">
            <div className="eyebrow">Papéis da equipe</div>
            <h2 id="papeis-title">
              Um só prontuário.
              <br />
              Três olhares.
            </h2>
            <div className="deal">
              {home.papeis.map((papel, idx) => (
                <article
                  className={`product-card ${CLASSES_PAPEL[idx] ?? "card-one"}`}
                  key={papel.titulo}
                >
                  <i aria-hidden="true">{ICONES_PAPEL[idx] ?? "✦"}</i>
                  <h2>{papel.titulo}</h2>
                  <p>{papel.texto}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="developers block" id="integracao">
          <div className="split-label">
            <span className="eyebrow">Prontuário estruturado</span>
            <span className="eyebrow">Copiloto por ofício</span>
          </div>
          <div className="dev-grid">
            <div className="dev-copy">
              <h2>
                Como a estação adapta
                <br />o roteiro da consulta?
              </h2>
              <p>
                Cada registro identifica o ofício, a linha de cuidado e a classificação do paciente.
                Assim, o alerta que sobe para a medicina é diferente do lembrete da enfermagem ou do
                serviço social.
              </p>
              <div className="actions">
                <button className="btn primary" type="button" onClick={() => abrirModal("registro")}>
                  Ver exemplo de registro <i className="play" aria-hidden="true" />
                </button>
                <a className="btn secondary" href="#experiencia">
                  Rever a demonstração
                </a>
              </div>
            </div>

            <div className="dev-visual">
              <div className="keys-frame">
                <img
                  src="/lume/protocolo-aps.svg"
                  alt="Módulos clínicos integrados de protocolo e acompanhamento da atenção primária"
                  loading="lazy"
                />
              </div>
              <div className="event-card" aria-hidden="true">
                <div className="event-head">
                  <span className="event-dot" />
                  <b>conduta.registrada</b>
                  <span className="event-paid">✓ Promoção</span>
                </div>
                <pre>
                  <code>
                    <span className="ln">{"{"}</span>
                    <span className="ln">
                      {"  "}
                      <i>&quot;evento&quot;</i>: <em>&quot;conduta.registrada&quot;</em>,
                    </span>
                    <span className="ln ref">
                      {"  "}
                      <i>&quot;linha_cuidado&quot;</i>: <em>&quot;hipertensao_aps&quot;</em>,
                    </span>
                    <span className="ln">
                      {"  "}
                      <i>&quot;oficio&quot;</i>: <em>&quot;medicina&quot;</em>,
                    </span>
                    <span className="ln">
                      {"  "}
                      <i>&quot;classificacao&quot;</i>: <u>&quot;sadio&quot;</u>,
                    </span>
                    <span className="ln">
                      {"  "}
                      <i>&quot;destino&quot;</i>: <em>&quot;linha_do_tempo&quot;</em>
                    </span>
                    <span className="ln">{"}"}</span>
                  </code>
                </pre>
              </div>
            </div>
          </div>
        </section>

        <section className="clients" id="historias" aria-label="Linhas de cuidado e relatos ilustrativos">
          <div className="eyebrow client-label">Linhas de cuidado acompanhadas na APS</div>
          <div className="brands-track" aria-hidden="true">
            <div className="brand-set">
              {LINHAS_CUIDADO.map((item) => (
                <b key={`a-${item}`}>{item}</b>
              ))}
            </div>
            <div className="brand-set">
              {LINHAS_CUIDADO.map((item) => (
                <b key={`b-${item}`}>{item}</b>
              ))}
            </div>
          </div>

          <div className="quote-wrap">
            <div className="quote-mark" aria-hidden="true">
              “
            </div>
            <div
              id="quote"
              ref={quoteRef}
              aria-live="polite"
              onTouchStart={(e) => {
                touchStartX.current = e.changedTouches[0]?.clientX ?? 0;
              }}
              onTouchEnd={(e) => {
                const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
                if (Math.abs(dx) > 45) mostrarRelato(relatoAtual + (dx < 0 ? 1 : -1));
              }}
            >
              <blockquote>{relato.texto}</blockquote>
              <div className="byline">
                <span className="profile" style={{ background: relato.cor }}>
                  {relato.iniciais}
                </span>
                <span>
                  <b className="person">{relato.nome}</b>
                  <small className="business">{`${relato.unidade} · Relato ilustrativo`}</small>
                </span>
              </div>
            </div>
            <div className="dots" aria-label="Selecionar relato">
              {RELATOS.map((item, i) => (
                <button
                  key={item.nome}
                  type="button"
                  aria-label={`Ver relato de ${item.nome}`}
                  aria-pressed={i === relatoAtual}
                  onClick={() => mostrarRelato(i)}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="statement">
          <div className="statement-stage">
            <div className="statement-line" aria-hidden="true">
              <span>Um prontuário. Toda a equipe.</span>
              <i className="brand-mark">
                <i className="symbol" />
              </i>
            </div>
            <div className="flood" aria-hidden="true" />
            <div className="pricing">
              <a className="brand-tile" href="#inicio" aria-label="Toda Saúde, voltar ao início">
                <i className="symbol" />
              </a>
              <h2>
                Pronto para abrir
                <br />a estação?
              </h2>
              <div className="actions">
                <a className="btn primary" href={acaoHref}>
                  {comSessao ? "Ir para a estação" : "Acessar a estação"}{" "}
                  <i className="play" aria-hidden="true" />
                </a>
                <button className="btn light" type="button" onClick={() => abrirModal("simulador")}>
                  Simular painel da equipe
                </button>
              </div>
            </div>
          </div>
          <span id="simulador" className="cta-anchor" />
        </section>
      </main>

      <footer>
        <div className="footer-grid">
          <div>
            <a href="#inicio" aria-label="Toda Saúde, início">
              <i className="symbol" />
            </a>
            <h2>
              A estação clínica da equipe
              <br />
              na UBS e na busca ativa.
            </h2>
          </div>
          <nav aria-label="Estação">
            <strong>Estação</strong>
            <a href="#sobre">O cuidado na UBS</a>
            <a href="#papeis">Papéis da equipe</a>
            <a href="#historias">Linhas de cuidado</a>
            <a href="#simulador">Simulador APS</a>
          </nav>
          <nav aria-label="Acesso">
            <strong>Acesso</strong>
            <a href={acaoHref}>{comSessao ? "Ir para a estação" : "Acessar com e-mail"}</a>
            <button type="button" onClick={() => abrirModal("ajuda")}>
              Como explorar
            </button>
            <button type="button" onClick={() => abrirModal("demo")}>
              Sobre a demonstração
            </button>
          </nav>
          <nav aria-label="Protocolo">
            <strong>Protocolo</strong>
            <a href="#integracao">Copiloto por ofício</a>
            <button type="button" onClick={() => abrirModal("registro")}>
              Exemplo de registro
            </button>
            <button type="button" onClick={() => abrirModal("simulador")}>
              Painel da microárea
            </button>
          </nav>
        </div>
        <div className="foot-base">
          <span>◎ &nbsp;Português (BR)</span>
          <span>{home.rodape}</span>
          <div className="share" aria-label="Compartilhar página">
            <button
              type="button"
              aria-label="Copiar link"
              title="Copiar link"
              onClick={() => void copiar(window.location.href.split("#")[0] ?? "", "link")}
            >
              ⧉
            </button>
          </div>
        </div>
      </footer>

      <dialog
        id="detail"
        ref={dialogRef}
        aria-labelledby="dialog-title"
        onClose={() => {
          setModal(null);
          retornoFocoRef.current?.focus({ preventScroll: true });
        }}
        onClick={(e) => {
          if (e.target !== dialogRef.current) return;
          const r = dialogRef.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          ) {
            fecharModal();
          }
        }}
      >
        <button
          className="dialog-close"
          type="button"
          aria-label="Fechar janela"
          onClick={fecharModal}
        >
          ×
        </button>

        {modal === "registro" ? (
          <div>
            <div className="eyebrow">Prontuário estruturado</div>
            <h2 id="dialog-title">Evento de conduta na APS</h2>
            <p>
              Cada evolução ou reclassificação carrega o ofício de quem atendeu e a linha de
              cuidado, atualizando a leitura para o restante da equipe.
            </p>
            <pre>
              <code>{EXEMPLO_REGISTRO}</code>
            </pre>
            <button
              className="btn secondary"
              type="button"
              onClick={() => void copiar(EXEMPLO_REGISTRO, "api")}
            >
              {copiadoApi ? "Exemplo copiado" : "Copiar exemplo"}
            </button>
          </div>
        ) : null}

        {modal === "simulador" ? (
          <div>
            <div className="eyebrow">/ Simulação APS</div>
            <h2 id="dialog-title">Painel da equipe de saúde</h2>
            <p>
              Estime a divisão entre pessoas em Promoção (perfil sadio) e em Prevenção (monitoradas)
              na sua área adscrita.
            </p>
            <form onSubmit={(e) => e.preventDefault()}>
              <label>
                Pessoas cadastradas na equipe
                <input
                  type="number"
                  min={200}
                  max={12000}
                  step={100}
                  value={pacientesPainel}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setPacientesPainel(Number.isFinite(n) && n > 0 ? n : 200);
                  }}
                />
              </label>
              <label>
                Perfil da microárea (taxa em prevenção)
                <select
                  value={String(taxaMonitorados)}
                  onChange={(e) => setTaxaMonitorados(Number(e.target.value))}
                >
                  <option value="0.2">Território jovem · 20% monitorados</option>
                  <option value="0.28">Equipe padrão APS · 28% monitorados</option>
                  <option value="0.4">Alta vulnerabilidade · 40% monitorados</option>
                </select>
              </label>
              <output aria-live="polite">
                {`${promocao.toLocaleString("pt-BR")} em Promoção · ${monitorados.toLocaleString("pt-BR")} em Prevenção · ~${consultasSemana} consultas/sem · ~${visitasMes} visitas/mês`}
              </output>
            </form>
            <p className="fine">
              Estimativa ilustrativa para demonstração da organização por linhas de cuidado.
            </p>
          </div>
        ) : null}

        {modal === "ajuda" ? (
          <div>
            <div className="eyebrow">/ Ajuda</div>
            <h2 id="dialog-title">Como explorar</h2>
            <details open>
              <summary>Como vejo as telas do celular?</summary>
              <p>
                Role a página para passar da fila do dia ao copiloto clínico e à conduta salva. Na
                cena do celular, use os botões de zoom ou o gesto de pinça. Com movimento reduzido,
                escolha cada tela pelos botões abaixo do celular.
              </p>
            </details>
            <details>
              <summary>Como acesso a estação real?</summary>
              <p>
                Clique em “Entrar” e use o e-mail e a senha fornecidos pela gestão do município. No
                primeiro acesso, a estação pede uma senha nova.
              </p>
            </details>
            <details>
              <summary>Os pacientes da demonstração são reais?</summary>
              <p>
                Não. Todos os nomes, CNS, sinais vitais e condutas exibidos na demonstração são
                fictícios e não saem da tela.
              </p>
            </details>
          </div>
        ) : null}

        {modal === "demo" ? (
          <div>
            <div className="eyebrow">/ Demonstração</div>
            <h2 id="dialog-title">Sobre a versão atual</h2>
            <p>
              Esta versão entrega a homepage, o login de profissionais ativos, a troca de primeira
              senha e a estação em modo demonstração clínica com os pacientes fictícios do
              protótipo.
            </p>
            <p className="fine">{home.rodape}</p>
          </div>
        ) : null}
      </dialog>

      <div className="feedback" role="status">
        {feedback}
      </div>
    </div>
  );
}
