"use strict";

// Все тексты приходят из config.yaml через content.json и вставляются как текст, не HTML.
// Приложение лежит на обычном хостинге: гайд, счёт и доступ выдаёт бот, сюда ведут ссылки на него.

const $ = (id) => document.getElementById(id);

const ICONS = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  guide: "M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM3 7h18v4H3zM12 7v14M12 7S10.500 3 8 3a2 2 0 0 0 0 4zM12 7s1.500-4 4-4a2 2 0 0 1 0 4z",
  course: "M12 6v15M12 6C10 4.500 7 4 3 4v14c4 0 7 .5 9 3 2-2.500 5-3 9-3V4c-4 0-7 .5-9 2z",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6 8-6s8 2 8 6",
  check: "m5 12.500 4.500 4.500L19 7.500",
  down: "m6 9 6 6 6-6",
  right: "M5 12h14M13 6l6 6-6 6",
};
const TABS = [
  ["home", "Главная"],
  ["guide", "Бесплатно"],
  ["course", "Курс"],
  ["profile", "Профиль"],
];

let data = null;
let tg = null;
let status = null;
const reported = new Set();
let tab = new URLSearchParams(location.search).get("tab") || "home";
let style = null;
let sort = "views";

/* ---------- мелочи ---------- */

function h(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, "");
    else if (value !== false && value != null) node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((child) => child != null && child !== false));
  return node;
}

function icon(name, size = 18) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const attributes = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.75, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);
  const path = document.createElementNS(ns, "path");
  if (name === "star") {
    path.setAttribute("d", "m12 2.500 2.900 6.100 6.600.9-4.800 4.600 1.200 6.600L12 17.500l-5.900 3.200 1.200-6.600L2.500 9.500l6.600-.9z");
    svg.setAttribute("fill", "currentColor");
  } else {
    path.setAttribute("d", ICONS[name]);
  }
  svg.append(path);
  return svg;
}

const number = (value) => value.toLocaleString("ru-RU");
const compact = (value) => new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(value);

async function api(path, method) {
  const response = await fetch(path, { method, headers: { "X-Telegram-Init-Data": tg.initData } });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

// Открывает чат с ботом на нужном экране: guide, buy или buy-<id тарифа>.
function openBot(screen) {
  const url = `https://t.me/${data.app.bot}?start=${screen}`;
  if (!tg?.initData) {
    location.href = url;
    return;
  }
  tg.openTelegramLink(url);
  tg.close(); // иначе приложение останется поверх чата
}

function buy(screen) {
  report("app_buy");
  openBot(screen);
}

/* ---------- разделы ---------- */

function homeView() {
  const { app, guide } = data;
  const user = tg?.initDataUnsafe?.user;
  return [
    user
      ? h("header", { class: "hello" },
          h("h1", null, h("span", null, "Привет, "), user.first_name),
          user.photo_url && h("img", { class: "avatar", src: user.photo_url, alt: "" }))
      : h("header", { class: "hello" }, h("h1", null, data.course.title)),
    h("button", { class: "hero tight", type: "button", onclick: () => go("guide") },
      h("p", { class: "label" }, "Бесплатный гайд"),
      h("h2", null, guide.title),
      h("p", null, guide.intro),
      h("span", { class: "pill" }, "Забрать"),
      h("div", { class: "talk", "aria-hidden": "true" },
        h("div", { class: "mine" }, "воронка"),
        h("div", { class: "reply" }, "Держи гайд, он в боте: ", h("u", null, "открыть")))),
    app.chain.length > 0 && h("section", null,
      h("h2", null, "Что происходит после ролика"),
      h("ol", { class: "card chain" }, app.chain.map((step) =>
        h("li", null,
          h("span", { class: "dot" }, icon("check", 16)),
          h("div", null, h("h3", null, step.title), h("p", null, step.note)))))),
    h("section", { class: "card offer" },
      h("p", { class: "muted" }, "Полный курс"),
      h("h2", null, data.course.title),
      h("p", { class: "lead", style: "margin-top:8px" }, app.summary),
      h("div", { class: "price" }, price("от "),
        h("button", { class: "pill", type: "button", onclick: () => go("course") }, "Что внутри"))),
    app.videos.length > 0 && h("section", null,
      h("h2", null, "Сделано этим способом"),
      h("div", { class: "strip" }, app.videos.slice(0, 6).map(reel)),
      h("button", { class: "more", type: "button", onclick: () => go("videos") }, "Все ролики", icon("right"))),
    app.stats.length > 0 && h("section", null,
      h("h2", null, "Мои цифры"),
      h("div", { class: "stack" }, app.stats.map((stat) =>
        h("div", { class: "card stat" },
          h("b", null, stat.value), h("p", null, stat.label),
          stat.source && h("p", { class: "muted" }, stat.source))))),
    app.reviews.length > 0 && h("section", null,
      h("h2", null, "Отзывы учеников"),
      h("div", { class: "stack" }, app.reviews.map((review) =>
        h("figure", { class: "card" },
          h("blockquote", null, review.text),
          h("figcaption", { class: "muted", style: "margin-top:12px" }, review.name))))),
    faq(),
    footnote(),
  ];
}

function guideView() {
  const { guide } = data;
  return [
    h("header", null,
      h("h1", null, guide.title),
      h("p", { class: "lead" }, guide.intro)),
    h("section", { class: "tight" },
      h("ol", { class: "card steps" }, guide.steps.map((step, index) =>
        h("li", null,
          h("span", { class: "n" }, String(index + 1)),
          h("div", null, h("h3", null, step.title), step.time && h("p", { class: "muted" }, step.time)))))),
    h("section", { class: "tight" },
      h("button", { class: "pill wide", type: "button", onclick: () => openBot("guide") }, "Забрать гайд в боте"),
      h("p", { class: "muted", style: "margin-top:12px" }, "Гайд с промптами придёт в чат. Он бесплатный, нужна только подписка на канал.")),
    h("section", { class: "card offer" },
      h("h2", null, "Дальше — вся воронка целиком"),
      h("p", { class: "lead", style: "margin-top:8px" }, data.app.summary),
      h("div", { class: "price" }, price("от "),
        h("button", { class: "pill", type: "button", onclick: () => go("course") }, "Что внутри"))),
    footnote(),
  ];
}

function courseView() {
  const { app } = data;
  return [
    h("header", null, h("h1", null, data.course.title), h("p", { class: "lead" }, app.summary)),
    h("section", null,
      h("h2", null, "Программа"),
      h("div", null, data.course.modules.map((module, index) =>
        h("details", { open: index === 0 },
          h("summary", null, h("span", { class: "n" }, String(index)), module.title, icon("down")),
          h("ul", { class: "inside" }, module.lessons.map((lesson) => h("li", null, lesson))))))),
    app.includes.length > 0 && h("section", null,
      h("h2", null, "Что ты получишь"),
      h("ul", { class: "card ticks" }, app.includes.map((item) =>
        h("li", null, icon("check"), h("span", null, item))))),
    h("section", null,
      h("h2", null, "Тарифы"),
      h("div", { class: "stack" }, data.course.tariffs.map((tariff) =>
        h("article", { class: "card offer" },
          h("h3", null, tariff.title),
          h("ul", { class: "ticks", style: "margin-top:12px" }, tariff.includes.map((item) =>
            h("li", null, icon("check"), h("span", null, item)))),
          h("div", { class: "price" }, sum(tariff.stars),
            h("button", { class: "pill", type: "button", "aria-label": `Купить тариф «${tariff.title}»`, onclick: () => buy(`buy-${tariff.id}`) }, "Купить"))))),
      h("p", { class: "muted", style: "margin-top:12px" }, "Платишь один раз. Счёт и доступ пришлёт бот.")),
    faq(),
    footnote(),
  ];
}

function videosView() {
  const styles = [...new Set(data.app.videos.map((video) => video.style))];
  // В конфиге новые ролики сверху, поэтому «сначала новые» — это исходный порядок.
  const videos = data.app.videos.filter((video) => !style || video.style === style);
  if (sort === "views") videos.sort((a, b) => b.views - a.views);
  const chip = (label, active, action) =>
    h("button", { class: "chip", type: "button", "aria-pressed": String(active), onclick: () => { action(); render(); } }, label);
  return [
    h("header", null, h("h1", null, "Ролики"), h("p", { class: "lead" }, "Нажми на ролик, чтобы посмотреть его целиком")),
    styles.length > 1 && h("div", { class: "chips tight" },
      chip(`Все ${data.app.videos.length}`, !style, () => { style = null; }),
      styles.map((name) => chip(name, style === name, () => { style = name; }))),
    h("div", { class: "chips tight" },
      chip("По просмотрам", sort === "views", () => { sort = "views"; }),
      chip("Сначала новые", sort === "new", () => { sort = "new"; })),
    h("div", { class: "grid tight" }, videos.map(reel)),
    footnote(),
  ];
}

function profileView() {
  const user = tg?.initDataUnsafe?.user;
  const access = { buyer: "Открыт", new: "Не куплен", lead: "Не куплен" }[status] || "Покажет бот";
  return [
    h("header", { class: "hello" },
      h("h1", null, user ? user.first_name : "Профиль"),
      user?.photo_url && h("img", { class: "avatar", src: user.photo_url, alt: "" })),
    h("dl", { class: "facts tight" },
      h("div", null, h("dt", null, "Доступ к курсу"), h("dd", null, access)),
      h("div", null, h("dt", null, "Бесплатный гайд"), h("dd", null, "В чате с ботом"))),
    h("div", { class: "row tight" },
      h("button", { class: "pill", type: "button", onclick: () => openBot("buy") }, "Мои уроки"),
      h("button", { class: "ghost", type: "button", onclick: () => openBot("guide") }, "Гайд")),
  ];
}

const minPrice = () => Math.min(...data.course.tariffs.map((tariff) => tariff.stars));

function sum(stars, prefix = "") {
  return h("span", { class: "sum" }, prefix + number(stars), icon("star", 24));
}

const price = (prefix) => sum(minPrice(), prefix);

function reel(video) {
  return h("a", { class: "reel", href: video.url, target: "_blank", rel: "noopener", onclick: (event) => {
    if (!tg?.initData) return;
    event.preventDefault();
    tg.openLink(video.url);
  } },
    h("div", { class: "cover" },
      h("img", { src: `covers/${encodeURIComponent(video.cover)}`, alt: "", loading: "lazy" }),
      h("span", { class: "views" }, `${compact(video.views)} просм.`)),
    h("p", { class: "muted" }, video.style),
    h("h3", null, video.title));
}

function faq() {
  return data.app.faq.length > 0 && h("section", { class: "faq" },
    h("h2", null, "Частые вопросы"),
    h("div", null, data.app.faq.map((item) =>
      h("details", null, h("summary", null, item.q, icon("down")), h("p", { class: "inside" }, item.a)))));
}

function footnote() {
  return data.app.footnote && h("p", { class: "muted" }, data.app.footnote);
}

/* ---------- навигация ---------- */

const VIEWS = { home: homeView, guide: guideView, course: courseView, videos: videosView, profile: profileView };

function render() {
  $("view").replaceChildren(...VIEWS[tab]().filter(Boolean));
  $("tabs").replaceChildren(...TABS.map(([name, label]) =>
    h("button", { type: "button", "aria-current": (name === tab || (tab === "videos" && name === "home")) && "page", onclick: () => go(name) },
      icon(name, 24), label)));
  $("buy").hidden = status === "buyer";
  $("buy").replaceChildren(`Купить курс — от ${number(minPrice())}`, icon("star"));
  lightChain();
  if (tg?.initData) tab === "videos" ? tg.BackButton.show() : tg.BackButton.hide();
  if (tab === "guide" || tab === "course") report(`app_${tab}`);
}

function go(name) {
  tab = name;
  render();
  scrollTo(0, 0);
  $("view").focus({ preventScroll: true });
}

let chainPlayed = false;
function lightChain() {
  const chain = document.querySelector(".chain");
  if (!chain) return;
  const steps = [...chain.children];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (chainPlayed || still) return steps.forEach((step) => step.classList.add("on"));
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    chainPlayed = true;
    steps.forEach((step, index) => setTimeout(() => step.classList.add("on"), 300 + index * 450));
  }, { threshold: 0.4 });
  observer.observe(chain);
}

/* ---------- Telegram ---------- */

// Действия для статистики владельца: каждое не чаще раза за открытие приложения.
// Работает, только когда приложение открыто с сервера самого бота.
async function report(name) {
  if (!data?.live || !tg?.initData || reported.has(name)) return;
  reported.add(name);
  try {
    status = (await api(`api/events/${name}`, "POST")).status;
  } catch (error) {
    reported.delete(name);
    console.warn(error);
  }
}

async function connectTelegram() {
  tg = window.Telegram?.WebApp;
  if (!tg?.initData) return; // открыли в обычном браузере
  tg.ready();
  tg.expand();
  if (tg.isVersionAtLeast("6.1")) {
    tg.setHeaderColor("#111210");
    tg.setBackgroundColor("#111210");
  }
  tg.BackButton.onClick(() => go("home"));
  await opened();
}

// Telegram и тексты загружаются в любом порядке, дожидаемся обоих.
async function opened() {
  if (!data || !tg?.initData) return;
  await report("app_open");
  render();
}

$("buy").addEventListener("click", () => buy("buy"));

async function load() {
  try {
    const response = await fetch("content.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(response.status);
    data = await response.json();
  } catch (error) {
    console.error(error);
    $("view").replaceChildren(
      h("h1", null, "Не удалось загрузить"),
      h("p", { class: "tight lead" }, "Проверь интернет и попробуй ещё раз"),
      h("button", { class: "pill tight", type: "button", onclick: load }, "Повторить"));
    return;
  }
  document.title = data.course.title;
  if (!VIEWS[tab] || (tab === "videos" && !data.app.videos.length)) tab = "home";
  render();
  opened();
}

load();
