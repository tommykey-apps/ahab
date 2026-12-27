/*! lav-css | MIT License | https://github.com/lav-dd/lav-css
 * デジタル庁デザインシステムのコード（MIT License、Copyright (c) 2025 デジタル庁）を含む
 * 書き出したファイル。直すときは src を直して node build.mjs を実行する
 */
const { Calendar } = (() => {
class Calendar extends HTMLElement {
  #abort = null;
  #displayYear = new Date().getFullYear();
  #displayMonth = new Date().getMonth();
  #selectedDate = null;
  #minDate = null;
  #maxDate = null;
  #cellTemplateCache = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#preventFormSubmission();
    this.#initializeCalendar();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  static observedAttributes = ["min-date", "max-date"];
  attributeChangedCallback(name) {
    if (name === "min-date" || name === "max-date") {
      this.#initializeDateRange();
      this.#populateYearSelect();
      this.#renderCalendar();
    }
  }

  // DADSのHTMLはボタンに type がなく、フォームの中で押すと送信されるので補う（lavで追加）
  #preventFormSubmission() {
    for (const root of [this, this.#cellTemplate.content]) {
      for (const button of root.querySelectorAll("button:not([type])")) {
        button.type = "button";
      }
    }
  }

  #initializeCalendar() {
    this.#initializeDateRange();
    this.#populateYearSelect();
    this.#renderCalendar();
  }

  #setupEventListeners() {
    const { signal } = this.#abort;
    this.#calendarTable.addEventListener(
      "click",
      (e) => this.#handleDateClick(e),
      { signal },
    );
    this.#calendarTable.addEventListener(
      "keydown",
      (e) => this.#handleKeydown(e),
      { signal },
    );
    this.#prevMonthButton.addEventListener(
      "click",
      () => this.#navigateMonth(-1),
      { signal },
    );
    this.#nextMonthButton.addEventListener(
      "click",
      () => this.#navigateMonth(1),
      { signal },
    );
    this.#yearSelect.addEventListener(
      "change",
      (e) => this.#handleYearChange(e),
      { signal },
    );
    this.#deleteButton.addEventListener(
      "click",
      () => this.#deleteSelectedDate(),
      { signal },
    );
    this.#todayButton.addEventListener("click", () => this.#selectToday(), {
      signal,
    });
  }

  #initializeDateRange() {
    const now = new Date();
    const nowYear = now.getFullYear();
    const nowMonth = now.getMonth();
    const nowDate = now.getDate();

    let minDateAttr = this.getAttribute("min-date");
    let maxDateAttr = this.getAttribute("max-date");

    if (minDateAttr > maxDateAttr) {
      minDateAttr = null;
      maxDateAttr = null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(minDateAttr)) {
      const [year, month, date] = minDateAttr.split("-");
      this.#minDate = new Date(year, month - 1, date);
    } else {
      this.#minDate = new Date(nowYear - 1, nowMonth, nowDate);
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(maxDateAttr)) {
      const [year, month, date] = maxDateAttr.split("-");
      this.#maxDate = new Date(year, month - 1, Number(date) + 1);
    } else {
      this.#maxDate = new Date(nowYear + 1, nowMonth, nowDate);
    }

    const closestDate = this.#getClosestDateInRange(now);
    this.#displayYear = closestDate.getFullYear();
    this.#displayMonth = closestDate.getMonth();
  }

  #populateYearSelect() {
    const startYear = this.#minDate.getFullYear();
    const endYear = this.#previousMaxDate.getFullYear();

    this.#yearSelect.innerHTML = "";

    for (let year = startYear; year <= endYear; year++) {
      const option = document.createElement("option");
      option.value = year;
      option.textContent = this.#formatJapaneseYear(year);
      this.#yearSelect.appendChild(option);
    }

    this.#yearSelect.value = this.#displayYear;
  }

  // 和暦付きの年表示
  #formatJapaneseYear(year) {
    const date = new Date(year, 0, 1);
    const parts = new Intl.DateTimeFormat("ja-JP-u-ca-japanese", {
      era: "long",
      year: "numeric",
    }).formatToParts(date);

    const era = parts.find((part) => part.type === "era")?.value || "";
    const yearValue = parts.find((part) => part.type === "year")?.value || "";

    return `${year}年(${era}${yearValue}年)`;
  }

  #isDateInRange(date) {
    // Invalid Date
    if (Number.isNaN(date.getTime())) {
      return false;
    }

    // 時刻部分を無視して日付のみで比較
    const dateOnly = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
    );
    return dateOnly >= this.#minDate && dateOnly < this.#maxDate;
  }

  #getClosestDateInRange(date) {
    if (date < this.#minDate) {
      return new Date(this.#minDate);
    }
    if (date >= this.#maxDate) {
      return new Date(this.#previousMaxDate);
    }
    return new Date(date);
  }

  #renderCalendar() {
    const displayYear = this.#displayYear;
    const displayMonth = this.#displayMonth;
    const selectedDate = this.#selectedDate;
    const yearSelect = this.#yearSelect;
    const prevMonthButton = this.#prevMonthButton;
    const isPreviousMonthAvailable = this.#isPreviousMonthAvailable;
    const currentMonth = this.#currentMonth;
    const nextMonthButton = this.#nextMonthButton;
    const isNextMonthAvailable = this.#isNextMonthAvailable;
    const calendarHeadingForAnnouncement = this.#calendarHeadingForAnnouncement;
    const calendarTable = this.#calendarTable;
    const tbody = this.#tbody;
    const calendarHasSelectedDate = this.#calendarHasSelectedDate;
    const calendarHasToday = this.#calendarHasToday;

    /* コントロール要素の更新 */

    yearSelect.value = displayYear;

    prevMonthButton.setAttribute("aria-disabled", !isPreviousMonthAvailable);
    nextMonthButton.setAttribute("aria-disabled", !isNextMonthAvailable);

    /* カレンダーテーブルの描画 */

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    for (const row of tbody.querySelectorAll("tr")) row.remove();

    const firstDay = new Date(displayYear, displayMonth, 1);
    const lastDay = new Date(displayYear, displayMonth + 1, 0);
    const startDate = new Date(firstDay);

    // 日曜日から開始
    startDate.setDate(startDate.getDate() - firstDay.getDay());

    const currentDate = new Date(startDate);
    let weekCount = 0;
    const maxWeeks = 6;

    while (weekCount++ < maxWeeks) {
      const row = document.createElement("tr");
      let weekContainsLastDay = false;

      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        const date = new Date(currentDate);
        const isCurrentMonth = date.getMonth() === displayMonth;
        const isInRange = this.#isDateInRange(date);
        const isToday = date.getTime() === today.getTime();

        const isDisabled = !isCurrentMonth || !isInRange;
        const isSelected =
          selectedDate && date.getTime() === selectedDate.getTime();
        const isFocusable =
          isSelected || (!calendarHasSelectedDate && isToday && !isDisabled);

        const cell = this.#createDateCell(date, {
          isDisabled,
          isSelected,
          isFocusable,
        });
        row.appendChild(cell);

        weekContainsLastDay ||= lastDay.getTime() === date.getTime();

        currentDate.setDate(currentDate.getDate() + 1);
      }

      tbody.appendChild(row);

      if (weekContainsLastDay) {
        break;
      }
    }

    // 選択済み日付も今日も表示されていない場合、どのセルにもtabindex=0がついていないため、
    // 最初のenabledな日付にtabindex=0を設定
    if (!calendarHasSelectedDate && !calendarHasToday) {
      const buttons = tbody.querySelectorAll(
        "[data-js-date-button]:not(:disabled)",
      );
      buttons[0]?.setAttribute("tabindex", "0");
    }

    /* 見出しとラベルの更新 */

    const formatter = new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "long",
    });
    const heading = formatter.format(firstDay);

    this.setAttribute("aria-label", heading);
    calendarHeadingForAnnouncement.textContent = heading;
    calendarTable.setAttribute("aria-label", heading);

    currentMonth.textContent = new Intl.DateTimeFormat("ja-JP", {
      month: "long",
    }).format(firstDay);
  }

  #createDateCell(date, { isDisabled, isSelected, isFocusable }) {
    const cell = this.#cellTemplate.content.cloneNode(true).firstElementChild;
    const button = cell.querySelector("button");

    button.textContent = date.getDate();

    const formatter = new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });
    const ariaLabel = formatter.format(date);

    if (isDisabled) {
      cell.setAttribute("aria-disabled", "true");
      button.disabled = true;
    }
    if (isSelected) {
      cell.setAttribute("aria-selected", "true");
      button.setAttribute("aria-label", `選択中 ${ariaLabel}`);
      button.setAttribute("data-selected", "true");
    } else {
      button.setAttribute("aria-label", ariaLabel);
    }
    button.tabIndex = isFocusable ? 0 : -1;

    button.dataset.year = date.getFullYear();
    button.dataset.month = date.getMonth();
    button.dataset.date = date.getDate();

    return cell;
  }

  #handleDateClick(e) {
    const button = e.target.matches("[data-js-date-button]") ? e.target : null;
    if (!button || button.disabled) return;

    const year = Number.parseInt(button.dataset.year);
    const month = Number.parseInt(button.dataset.month);
    const date = Number.parseInt(button.dataset.date);

    this.#selectDate(new Date(year, month, date));
  }

  #handleKeydown(e) {
    const button = e.target.matches("[data-js-date-button]") ? e.target : null;
    if (!button) return;

    const year = Number.parseInt(button.dataset.year);
    const month = Number.parseInt(button.dataset.month);
    const date = Number.parseInt(button.dataset.date);
    const currentDate = new Date(year, month, date);

    const targetDate = new Date(currentDate);

    switch (e.key) {
      case "ArrowUp":
        e.preventDefault();
        targetDate.setDate(targetDate.getDate() - 7);
        this.#navigateToDate(targetDate);
        break;
      case "ArrowDown":
        e.preventDefault();
        targetDate.setDate(targetDate.getDate() + 7);
        this.#navigateToDate(targetDate);
        break;
      case "ArrowLeft":
        e.preventDefault();
        targetDate.setDate(targetDate.getDate() - 1);
        this.#navigateToDate(targetDate);
        break;
      case "ArrowRight":
        e.preventDefault();
        targetDate.setDate(targetDate.getDate() + 1);
        this.#navigateToDate(targetDate);
        break;
    }
  }

  #navigateToDate(targetDate) {
    if (!this.#isDateInRange(targetDate)) {
      return;
    }

    this.setDisplayMonth(targetDate.getFullYear(), targetDate.getMonth());

    const targetButton = this.#calendarTable.querySelector(
      `[data-year="${targetDate.getFullYear()}"][data-month="${targetDate.getMonth()}"][data-date="${targetDate.getDate()}"]`,
    );
    if (targetButton) {
      for (const el of this.#calendarTable.querySelectorAll('[tabindex="0"]')) {
        el.setAttribute("tabindex", "-1");
      }
      targetButton.setAttribute("tabindex", "0");
      targetButton.focus();
    }
  }

  #selectDate(date) {
    this.#selectedDate = date;
    this.#renderCalendar();

    this.dispatchEvent(
      new CustomEvent("date-selected", {
        detail: { date },
        bubbles: true,
      }),
    );
  }

  #navigateMonth(direction) {
    if (direction === -1 && !this.#isPreviousMonthAvailable) return;
    if (direction === 1 && !this.#isNextMonthAvailable) return;
    this.setDisplayMonth(this.#displayYear, this.#displayMonth + direction);
  }

  #handleYearChange(e) {
    this.setDisplayMonth(Number.parseInt(e.target.value), this.#displayMonth);
  }

  #deleteSelectedDate() {
    this.#selectDate(null);
  }

  #selectToday() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (this.#isDateInRange(today)) {
      this.setDisplayMonth(today.getFullYear(), today.getMonth());
      this.#selectDate(today);
    }
  }

  setSelectedDate(date) {
    if (date && this.#isDateInRange(date)) {
      this.#selectedDate = date;
    } else {
      this.#selectedDate = null;
    }
    this.#renderCalendar();
  }

  setDisplayMonth(y, m) {
    const monthToDisplay = this.#getClosestDateInRange(new Date(y, m, 1));
    const year = monthToDisplay.getFullYear();
    const month = monthToDisplay.getMonth();
    const changed = this.#displayYear !== year || this.#displayMonth !== month;
    this.#displayYear = year;
    this.#displayMonth = month;
    if (changed) this.#renderCalendar();
  }

  focus() {
    const focusableElement =
      this.#calendarTable.querySelector('[tabindex="0"]');
    if (focusableElement) {
      focusableElement.focus();
    }
  }

  get #previousMaxDate() {
    return new Date(
      this.#maxDate.getFullYear(),
      this.#maxDate.getMonth(),
      this.#maxDate.getDate() - 1,
    );
  }

  get #isPreviousMonthAvailable() {
    const prevMonthLastDay = new Date(this.#displayYear, this.#displayMonth, 0);
    return this.#isDateInRange(prevMonthLastDay);
  }

  get #isNextMonthAvailable() {
    const nextMonthFirstDay = new Date(
      this.#displayYear,
      this.#displayMonth + 1,
      1,
    );
    return this.#isDateInRange(nextMonthFirstDay);
  }

  get #calendarHasSelectedDate() {
    return (
      this.#selectedDate &&
      this.#displayYear === this.#selectedDate.getFullYear() &&
      this.#displayMonth === this.#selectedDate.getMonth()
    );
  }

  get #calendarHasToday() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return (
      this.#displayYear === today.getFullYear() &&
      this.#displayMonth === today.getMonth() &&
      this.#isDateInRange(today)
    );
  }

  get #calendarHeadingForAnnouncement() {
    return this.querySelector("[data-js-calendar-heading]");
  }

  get #yearSelect() {
    return this.querySelector("[data-js-year-select]");
  }

  get #prevMonthButton() {
    return this.querySelector("[data-js-prev-month-button]");
  }

  get #nextMonthButton() {
    return this.querySelector("[data-js-next-month-button]");
  }

  get #currentMonth() {
    return this.querySelector("[data-js-current-month]");
  }

  get #calendarTable() {
    return this.querySelector("[data-js-calendar-table]");
  }

  get #tbody() {
    return this.querySelector("[data-js-calendar-tbody]");
  }

  get #cellTemplate() {
    if (!this.#cellTemplateCache) {
      this.#cellTemplateCache = this.querySelector("[data-js-cell-template]");
    }
    return this.#cellTemplateCache;
  }

  get #deleteButton() {
    return this.querySelector("[data-js-delete-button]");
  }

  get #todayButton() {
    return this.querySelector("[data-js-today-button]");
  }
}

customElements.define("dads-calendar", Calendar);
return { Calendar };
})();

(() => {
/*
 * カレンダーの月が変わったとき、進んだ向きから日付を滑り込ませる。
 * calendar.js と一緒に読み込むだけで動く。
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

/** 並んでいる日付から、年と月を通し番号で読む */
function readMonth(rows) {
  for (const row of rows) {
    const date = row.querySelector("[data-js-date-button]:not(:disabled)");
    if (date) return Number(date.dataset.year) * 12 + Number(date.dataset.month);
  }
  return null;
}

function slide(calendar, tbody, direction) {
  const style = getComputedStyle(calendar);
  const motion = Number.parseFloat(style.getPropertyValue("--lav-motion"));
  const options = {
    duration: readDuration(style, "--lav-duration-slow") * 0.8,
    easing: style.getPropertyValue("--lav-ease-spring").trim(),
    fill: "backwards",
  };
  const enter = (element, distance, delay) =>
    element.animate(
      { opacity: [0, 1], translate: [`${distance * direction * motion}px 0`, "0 0"] },
      { ...options, delay: delay * motion },
    );

  for (const row of tbody.rows) {
    [...row.cells].forEach((cell, column) => {
      const date = cell.querySelector("[data-js-date-button]:not(:disabled)");
      if (date) enter(date, 28, (direction > 0 ? column : 6 - column) * 22);
    });
  }

  const month = calendar.querySelector("[data-js-current-month]");
  if (month) enter(month, 14, 0);
}

const observer = new MutationObserver((records) => {
  const removed = new Map();
  for (const { target, removedNodes } of records) {
    if (!target.matches?.("[data-js-calendar-tbody]")) continue;
    const rows = [...removedNodes].filter((node) => node.localName === "tr");
    removed.set(target, [...(removed.get(target) ?? []), ...rows]);
  }

  for (const [tbody, rows] of removed) {
    const calendar = tbody.closest(".dads-calendar");
    const from = readMonth(rows);
    const to = readMonth(tbody.rows);
    if (!calendar || from === null || to === null || from === to) continue;
    // 日付ピッカーから開く瞬間は、面が出る動きに任せる
    if (calendar.getAnimations().some(({ currentTime }) => !currentTime)) continue;
    slide(calendar, tbody, Math.sign(to - from));
  }
});

observer.observe(document, { subtree: true, childList: true });
})();

const { Carousel, CarouselStepNav } = (() => {
class Carousel extends HTMLElement {
  #slideData = [];
  #currentIndex = 0;
  #abort = null;
  #widthObserver = null;

  connectedCallback() {
    if (!this.hasAttribute("breakpoint-rem")) {
      console.error(`<${this.localName}>: "breakpoint-rem" attr is required.`);
      return;
    }

    this.#abort = new AbortController();

    this.#widthObserver = new WidthObserver(this, this.#breakpointRem);

    this.#collectSlideData();
    this.#initializeSlideBgs();
    this.#setupEventListeners();

    requestAnimationFrame(() => {
      this.#update();
    });
  }

  disconnectedCallback() {
    this.#abort?.abort();
    this.#widthObserver?.disconnect();
  }

  #collectSlideData() {
    this.#slideData = this.#slides.map((slide) => {
      const link = slide.querySelector("a");
      const href = link?.href;
      const target = link?.target;
      const rel = link?.rel;

      return { el: slide, href, target, rel };
    });
  }

  #initializeSlideBgs() {
    for (const slide of this.#slideData) {
      const bg = slide.el.querySelector("[data-js-bg-container]");
      const image = this.#getSlideImage(slide, { noAlt: true });
      bg.innerHTML = "";
      bg.appendChild(image);
    }
  }

  #setupEventListeners() {
    const signal = this.#abort.signal;

    this.#nextButton.addEventListener("click", () => this.next(), { signal });

    this.#prevSlideButton.addEventListener("click", () => this.prev(), {
      signal,
    });
    this.#nextSlideButton.addEventListener("click", () => this.next(), {
      signal,
    });

    this.addEventListener("select", (event) => this.goTo(event.detail.index), {
      signal,
    });

    this.#widthObserver.addEventListener("change", () => this.#update(), {
      signal,
    });
  }

  #update() {
    const nextIndex = (this.#currentIndex + 1) % this.#slideData.length;
    const current = this.#slideData[this.#currentIndex];
    const next = this.#slideData[nextIndex];

    this.#currentNumber.textContent = this.#currentIndex + 1;

    if (this.#widthObserver.matches) {
      this.#mainPanel.setAttribute("role", "tabpanel");
      this.#mainPanel.setAttribute(
        "aria-label",
        `${this.#unit}${this.#currentIndex + 1}`,
      );
    } else {
      this.#mainPanel.removeAttribute("role");
      this.#mainPanel.removeAttribute("aria-label");
    }

    if (current.href) {
      this.#mainLink.href = current.href;
      this.#mainLink.target = current.target || "_self";
      this.#mainLink.rel = current.rel || "";
    } else {
      this.#mainLink.removeAttribute("href");
      this.#mainLink.removeAttribute("target");
      this.#mainLink.removeAttribute("rel");
    }

    this.#mainLabel.textContent = `${this.#unit}${this.#currentIndex + 1}`;

    const mainImage = this.#getSlideImage(current);
    this.#mainImages.innerHTML = "";
    this.#mainImages.appendChild(mainImage);

    const mainImageBg = this.#getSlideImage(current, { noAlt: true });
    this.#mainBg.innerHTML = "";
    this.#mainBg.appendChild(mainImageBg);

    // Workaround for macOS Safari reading bug
    this.#mainLink.replaceWith(this.#mainLink.cloneNode(true));

    const nextImage = this.#getSlideImage(next, { noAlt: true });
    this.#nextImageContainer.innerHTML = "";
    this.#nextImageContainer.appendChild(nextImage);

    const nextImageBg = this.#getSlideImage(next, { noAlt: true });
    this.#nextBg.innerHTML = "";
    this.#nextBg.appendChild(nextImageBg);

    this.#currentSlide.textContent = `${this.#currentIndex + 1} / ${this.#slideData.length}`;

    this.#slideContainer.innerHTML = "";
    this.#slideContainer.append(
      ...[
        ...this.#slideData.slice(this.#currentIndex + 1),
        ...this.#slideData.slice(0, this.#currentIndex),
      ].map((slide) => slide.el),
    );

    this.#stepNav.setSelectedIndex(this.#currentIndex);
  }

  #getSlideImage(slide, { noAlt } = {}) {
    const picture = slide.el.querySelector("picture");
    const img = slide.el.querySelector("img");

    const imgOrPicture = (picture || img).cloneNode(true);
    const imgEl = picture ? imgOrPicture.querySelector("img") : imgOrPicture;

    if (noAlt) {
      imgEl.alt = "";
    }

    return imgOrPicture;
  }

  next() {
    this.#currentIndex = (this.#currentIndex + 1) % this.#slideData.length;
    this.#update();
  }

  prev() {
    this.#currentIndex =
      (this.#currentIndex + this.#slideData.length - 1) %
      this.#slideData.length;
    this.#update();
  }

  goTo(index) {
    if (index < 0 || index >= this.#slideData.length) return;
    this.#currentIndex = index;
    this.#update();
  }

  get #breakpointRem() {
    return parseFloat(this.getAttribute("breakpoint-rem"));
  }

  get #unit() {
    return this.getAttribute("data-js-unit") || "Slide ";
  }

  get #slides() {
    return Array.from(this.querySelectorAll("[data-js-slide]"));
  }

  get #mainPanel() {
    return this.querySelector("[data-js-main-panel]");
  }

  get #mainLink() {
    return this.querySelector("[data-js-main-link]");
  }

  get #mainLabel() {
    return this.querySelector("[data-js-main-label]");
  }

  get #mainImages() {
    return this.querySelector("[data-js-main-images]");
  }

  get #mainBg() {
    return this.querySelector("[data-js-main-bg]");
  }

  get #currentNumber() {
    return this.querySelector("[data-js-current-number]");
  }

  get #nextButton() {
    return this.querySelector("[data-js-next-button]");
  }

  get #nextImageContainer() {
    return this.querySelector("[data-js-next-image-container]");
  }

  get #nextBg() {
    return this.querySelector("[data-js-next-bg]");
  }

  get #stepNav() {
    return this.querySelector("dads-carousel-step-nav");
  }

  get #prevSlideButton() {
    return this.querySelector("[data-js-prev-slide-button]");
  }

  get #nextSlideButton() {
    return this.querySelector("[data-js-next-slide-button]");
  }

  get #currentSlide() {
    return this.querySelector("[data-js-current-slide]");
  }

  get #slideContainer() {
    return this.querySelector("[data-js-slide-container]");
  }
}

class CarouselStepNav extends HTMLElement {
  #selectedIndex = 0;
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupEventListeners();
    this.#update();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupEventListeners() {
    const signal = this.#abort.signal;

    this.#tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => this.#selectTab(index), { signal });
    });

    this.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          this.#next();
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          this.#prev();
        }
      },
      { signal },
    );
  }

  #next() {
    const newIndex = (this.#selectedIndex + 1) % this.#tabs.length;
    this.#selectTab(newIndex);
  }

  #prev() {
    const newIndex =
      (this.#selectedIndex + this.#tabs.length - 1) % this.#tabs.length;
    this.#selectTab(newIndex);
  }

  #selectTab(index) {
    this.#selectedIndex = index;
    this.#update();

    this.#tabs[index].focus();

    const event = new CustomEvent("select", {
      detail: { index },
      bubbles: true,
    });
    this.dispatchEvent(event);
  }

  setSelectedIndex(index) {
    this.#selectedIndex = index;
    this.#update();
  }

  #update() {
    this.#tabs.forEach((tab, i) => {
      const isSelected = i === this.#selectedIndex;
      tab.setAttribute("aria-selected", isSelected ? "true" : "false");
      tab.tabIndex = isSelected ? 0 : -1;
    });
  }

  get #tabs() {
    return Array.from(this.querySelectorAll("[role='tab']"));
  }
}

class WidthObserver extends EventTarget {
  minWidth;
  matches;
  #resizeObserver;

  constructor(element, minWidthRem) {
    super();
    this.minWidth = minWidthRem;
    this.matches = false;

    this.#resizeObserver = new ResizeObserver((entries) => {
      requestAnimationFrame(() => {
        for (const entry of entries) {
          const widthPx = entry.borderBoxSize[0].inlineSize;
          const remSize = parseFloat(
            getComputedStyle(document.documentElement).fontSize,
          );
          const widthRem = widthPx / remSize;
          const currentMatches = widthRem >= minWidthRem;

          if (currentMatches !== this.matches) {
            this.matches = currentMatches;
            this.dispatchEvent(
              new CustomEvent("change", {
                detail: { matches: currentMatches },
              }),
            );
          }
        }
      });
    });

    this.#resizeObserver.observe(element);
  }

  disconnect() {
    this.#resizeObserver.disconnect();
  }
}

customElements.define("dads-carousel", Carousel);
customElements.define("dads-carousel-step-nav", CarouselStepNav);
return { Carousel, CarouselStepNav };
})();

(() => {
/*
 * カルーセルの画像を、進む向きに滑らせる。指で左右に払っても送れる。
 * carousel.js と一緒に読み込むだけで動く。画像の入れ替えそのものは、そちらが行う。
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

/** 直前の操作で決まった向き（1: 次へ、-1: 前へ）と、指で動かした量 */
const intents = new WeakMap();
const running = new WeakMap();

const readNumber = (node) => Number.parseInt(node?.textContent ?? "", 10);

function readTiming(element) {
  const style = getComputedStyle(element);
  return {
    motion: Number.parseFloat(style.getPropertyValue("--lav-motion")),
    options: {
      duration: readDuration(style, "--lav-duration-slow") * 0.8,
      easing: style.getPropertyValue("--lav-ease-out").trim(),
      fill: "both",
    },
  };
}

/** 画像を、今の画像の枠に重ねて置く。読み上げと操作の対象にはしない */
function overlay(main, image) {
  const layer = document.createElement("div");
  layer.className = "dads-carousel__leaving";
  layer.setAttribute("aria-hidden", "true");
  const container = document.createElement("div");
  container.className = "dads-carousel__image-container";
  container.append(image);
  layer.append(container);
  main.after(layer);
  return layer;
}

function slide(carousel, oldImage, direction, dragged) {
  const main = carousel.querySelector(".dads-carousel__panels .dads-carousel__main");
  const image = main.querySelector("[data-js-main-images]");
  const { motion, options } = readTiming(main);
  const width = main.clientWidth;

  // 滑っている途中で次へ送ったときは、今見えている位置から続ける
  const previous = running.get(carousel);
  const progress = previous?.effect.getComputedTiming().progress ?? 1;
  const start = dragged || (previous ? previous.lavFrom * (1 - progress) : 0);

  const layer = overlay(main, oldImage);
  const from = direction * width + start;
  const frames = (a, b) => (motion ? { translate: [`${a}px 0`, `${b}px 0`] } : { opacity: [1, 0] });
  layer.firstElementChild.animate(frames(start, -direction * width), options).onfinish = () =>
    layer.remove();

  if (!motion) return;
  const enter = image.animate(frames(from, 0), { ...options, fill: "none" });
  enter.lavFrom = from;
  running.set(carousel, enter);
}

function nudge(element, direction) {
  const { motion, options } = readTiming(element);
  element.animate(
    { opacity: [0, 1], translate: [`${20 * direction * motion}px 0`, "0 0"] },
    options,
  );
}

const observer = new MutationObserver((records) => {
  const changes = new Map();
  for (const { target, removedNodes, addedNodes } of records) {
    if (!(target instanceof Element)) continue;
    if (target.matches("[data-js-main-images]")) {
      const image = [...removedNodes].find((node) => node instanceof Element);
      if (image) changes.set(target, { image });
    } else if (target.matches("[data-js-current-number]")) {
      const carousel = target.closest(".dads-carousel");
      changes.set(carousel, {
        difference: readNumber(addedNodes[0]) - readNumber(removedNodes[0]),
      });
    }
  }

  // carousel.js は画像を入れ替えたあとにリンクごと作り直すので、外れたリンクから持ち主をたどる
  for (const { target, removedNodes } of records) {
    if (!(target instanceof Element) || !target.matches("[data-js-main-panel]")) continue;
    const old = [...changes.keys()].find((key) =>
      [...removedNodes].some((node) => node !== key && node.contains(key)),
    );
    const carousel = target.closest(".dads-carousel");
    const difference = changes.get(carousel)?.difference;
    const intent = intents.get(carousel);
    intents.delete(carousel);
    if (!old || !difference) continue;

    const direction = intent?.direction ?? Math.sign(difference);
    slide(carousel, changes.get(old).image, direction, intent?.dragged ?? 0);
    for (const selector of ["[data-js-next-image-container]", "[data-js-current-slide]"]) {
      const element = carousel.querySelector(selector);
      if (element) nudge(element.firstElementChild ?? element, direction);
    }
  }
});

observer.observe(document, { subtree: true, childList: true });

function remember(event) {
  const carousel = event.target.closest?.(".dads-carousel");
  if (!carousel) return;
  const isIn = (selector) => event.target.closest(selector);
  let direction = 0;
  if (event.type === "keydown") {
    if (!isIn("dads-carousel-step-nav")) return;
    if (/^Arrow(Right|Down)$/.test(event.key)) direction = 1;
    if (/^Arrow(Left|Up)$/.test(event.key)) direction = -1;
  } else if (isIn("[data-js-next-slide-button], [data-js-next-button]")) direction = 1;
  else if (isIn("[data-js-prev-slide-button]")) direction = -1;
  if (direction) intents.set(carousel, { direction });
  else intents.delete(carousel);
}

document.addEventListener("click", remember, true);
document.addEventListener("keydown", remember, true);

/* 指で左右に払う */

let drag = null;

function neighbor(carousel, direction) {
  const others = carousel.querySelector("[data-js-slide-container]");
  const slide = direction > 0 ? others?.firstElementChild : others?.lastElementChild;
  const image = slide?.querySelector("picture, img")?.cloneNode(true);
  for (const element of image ? [image, ...image.querySelectorAll("img")] : []) element.alt = "";
  return image;
}

function move(dx) {
  const { carousel, main, image, width } = drag;
  const direction = dx < 0 ? 1 : -1;
  if (drag.direction !== direction) {
    drag.layer?.remove();
    const next = neighbor(carousel, direction);
    drag.layer = next && overlay(main, next);
    drag.direction = direction;
  }
  drag.dx = dx;
  image.style.translate = `${dx}px 0`;
  if (drag.layer) {
    drag.layer.firstElementChild.style.translate = `${direction * width + dx}px 0`;
  }
}

function release(isCancelled) {
  const { carousel, main, image, layer, dx, direction, width, time } = drag;
  const speed = Math.abs(dx) / Math.max(1, performance.now() - time);
  const isSent = !isCancelled && layer && (Math.abs(dx) > width * 0.3 || (speed > 0.35 && Math.abs(dx) > 24));
  image.style.translate = "";

  if (isSent) {
    layer.remove();
    intents.set(carousel, { direction, dragged: dx });
    if (direction > 0) carousel.next();
    else carousel.prev();
    return;
  }

  const { options } = readTiming(main);
  image.animate({ translate: [`${dx}px 0`, "0 0"] }, { ...options, fill: "none" });
  if (!layer) return;
  layer.firstElementChild.animate(
    { translate: [`${direction * width + dx}px 0`, `${direction * width}px 0`] },
    options,
  ).onfinish = () => layer.remove();
}

document.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" || !event.isPrimary) return;
  const main = event.target.closest?.(".dads-carousel__panels .dads-carousel__main");
  const carousel = main?.closest("dads-carousel");
  if (!carousel) return;
  drag = {
    carousel,
    main,
    image: main.querySelector("[data-js-main-images]"),
    width: main.clientWidth,
    id: event.pointerId,
    x: event.clientX,
    time: performance.now(),
    dx: 0,
    isMoving: false,
  };
});

document.addEventListener("pointermove", (event) => {
  if (event.pointerId !== drag?.id) return;
  const dx = event.clientX - drag.x;
  if (!drag.isMoving && Math.abs(dx) < 8) return;
  drag.isMoving = true;
  move(dx);
});

for (const type of ["pointerup", "pointercancel"]) {
  document.addEventListener(type, (event) => {
    if (event.pointerId !== drag?.id) return;
    if (drag.isMoving) {
      release(type === "pointercancel");
      // 払ったあとに、画像のリンクを開かない
      const stop = (click) => {
        click.preventDefault();
        click.stopPropagation();
      };
      addEventListener("click", stop, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", stop, true), 50);
    }
    drag = null;
  });
}
})();

const { ComboboxSelect, matchesOption, sortOptions, getPickerPlacement } = (() => {
class ComboboxSelect extends HTMLElement {
  /**
   * @typedef {Object} OptionItem
   * @property {string} value
   * @property {string} label
   * @property {string} [subLabel]
   * @property {string} [sortKey]
   * @property {boolean} [disabled]
   * @property {boolean} [selected]
   */
  /**
   * @typedef {Object} OptionGroup
   * @property {string} group
   * @property {boolean} [disabled]
   * @property {OptionItem[]} items
   */

  static formAssociated = true;

  static observedAttributes = ["required"];

  static #PICKER_OFFSET_Y = -1;
  static #PICKER_MIN_WIDTH = 280;
  static #PICKER_VIEWPORT_MARGIN = 8;
  static #OPTION_ROW_HEIGHT_REM = new Map([
    ["lg", 61 / 16],
    ["md", 53 / 16],
    ["sm", 45 / 16],
  ]);

  static #MESSAGES = Object.freeze({
    label: Object.freeze({
      placeholder: "選択してください",
      noResults: "項目がありません",
      sortNone: "現在：なし",
      sortAsc: "現在：昇順",
      sortDesc: "現在：降順",
      searchInstruction: "Tabキーで{actions}",
      searchInstructionJoiner: "と",
      searchInstructionOptions: "表示オプション",
      selected: "選択中",
      checked: "チェックあり",
    }),
    announce: Object.freeze({
      searchResults: "{count}件の候補",
    }),
    error: Object.freeze({
      valueMissing: "このフィールドを入力してください。",
    }),
  });

  #abort = null;
  #internals = null;
  #items = [];
  #itemsByElement = new WeakMap();
  #groups = [];
  #sortDirection = "none";
  #cleanupPositioning = null;
  #idPrefix = `combobox-select-${Math.random().toString(36).slice(-6)}`;
  #initialSelections = new Map();
  #formDisabled = false;
  #multiple = false;
  #placeholderLabel = null;
  #originalChildOrder = [];
  #compositionEndedAt = -Infinity;
  #announceTimer = 0;

  connectedCallback() {
    this.#abort = new AbortController();
    if (!this.#internals) {
      this.#internals = this.attachInternals();
    }

    // On first connect, build UI from fallback <select>.
    // On reconnect, the UI is already built — just re-attach listeners.
    const fallback = this.querySelector("[data-js-select]");
    if (fallback) {
      this.#buildUI();
    }

    this.#setupEventListeners();
    this.#syncFormValue();
  }

  disconnectedCallback() {
    this.#abort.abort();
    clearTimeout(this.#announceTimer);
    this.#cleanupPositioning?.();
    this.#closingPicker?.remove();
  }

  attributeChangedCallback(name) {
    if (name === "required") {
      this.#trigger?.setAttribute("aria-required", String(this.required));
      this.#updateValidity();
    }
  }

  formDisabledCallback(disabled) {
    this.#formDisabled = disabled;
    const trigger = this.#trigger;
    if (!trigger) return;

    trigger.disabled = disabled;

    this.#closePicker();
  }

  formResetCallback() {
    for (const item of this.#items) {
      item.selected = this.#initialSelections.get(item) ?? false;
    }

    this.#syncOptionElements();
    this.#updateTriggerContent();
    this.#syncFormValue();
  }

  formStateRestoreCallback(state, _reason) {
    // state is a string (single select) or FormData (multiple select)
    if (state == null) return;

    if (state instanceof FormData) {
      const values = state.getAll(this.name);
      for (const item of this.#items) {
        item.selected = values.includes(item.value);
      }
    } else {
      let matched = false;
      for (const item of this.#items) {
        item.selected = item.value === state && (this.#multiple || !matched);
        matched ||= item.selected;
      }
    }

    this.#syncOptionElements();
    this.#updateTriggerContent();
    this.#syncFormValue();
  }

  /**
   * @param {(OptionItem | OptionGroup)[]} options
   */
  setOptions(options) {
    const hadListboxFocus = this.#listbox.contains(document.activeElement);
    this.#items = [];
    this.#itemsByElement = new WeakMap();
    this.#groups = [];
    this.#originalChildOrder = [];

    for (const entry of options) {
      if ("group" in entry) {
        const group = {
          label: entry.group,
          disabled: !!entry.disabled,
          items: [],
        };
        for (const opt of entry.items) {
          const item = this.#createItem(opt.value, opt.label, opt, group);
          group.items.push(item);
          this.#items.push(item);
        }
        this.#groups.push(group);
        this.#originalChildOrder.push({
          type: "group",
          group,
          items: [...group.items],
        });
      } else {
        const item = this.#createItem(entry.value, entry.label, entry, null);
        this.#items.push(item);
        this.#originalChildOrder.push({ type: "item", item });
      }
    }

    if (!this.#multiple) {
      let selected = false;
      for (const item of this.#items) {
        item.selected = item.selected && !selected;
        selected ||= item.selected;
      }
    }

    if (this.#sortDirection !== "none") {
      this.#sortItems();
    }
    this.#renderListbox(this.#listbox);
    if (this.#isOpen) this.#applyFilters();
    if (this.#isOpen && hadListboxFocus) this.#focusInitialOption();
    this.#updateTriggerContent();
    this.#syncFormValue();
    this.#initialSelections = new Map(
      this.#items.map((item) => [item, item.selected]),
    );
  }

  #createItem(
    value,
    label,
    { subLabel, sortKey, disabled, selected } = {},
    group,
  ) {
    const id = `${this.#idPrefix}-option-${Math.random().toString(36).slice(-6)}`;
    const item = {
      id,
      value,
      label,
      subLabel: subLabel || "",
      sortKey: sortKey || "",
      disabled: disabled || (group ? group.disabled : false),
      selected: !!selected,
      group,
    };
    return item;
  }

  /* --- UI Construction --- */

  #buildUI() {
    const fallback = this.querySelector("[data-js-select]");
    const select = fallback.querySelector("select") || fallback;
    const isDisabled = select.disabled;

    if (this.#sortButton) {
      const direction = this.getAttribute("default-sort") ?? "none";
      if (!["none", "asc", "desc"].includes(direction)) {
        throw new TypeError(
          `Invalid default-sort "${direction}". Expected "none", "asc", or "desc".`,
        );
      }
      this.#sortDirection = direction;
    }

    // Mirror relevant attributes from select to host for form association
    if (select.name) {
      this.setAttribute("name", select.name);
    }
    if (select.hasAttribute("required")) {
      this.setAttribute("required", "");
    }
    if (select.hasAttribute("form")) {
      this.setAttribute("form", select.getAttribute("form"));
    }
    if (isDisabled) {
      this.setAttribute("disabled", "");
    }
    this.#multiple = select.hasAttribute("multiple");
    this.#parseSelectOptions(select);
    fallback.remove();

    if (this.#sortButton) {
      if (this.#sortDirection !== "none") {
        this.#sortItems();
      }
      this.#updateSortIcon();
    }

    const trigger = this.#trigger;
    trigger.setAttribute("aria-controls", `${this.#idPrefix}-picker`);
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-required", String(this.required));
    trigger.id = select.id || `${this.#idPrefix}-trigger`;
    for (const name of ["aria-label", "aria-labelledby"]) {
      if (select.hasAttribute(name)) {
        trigger.setAttribute(name, select.getAttribute(name));
      }
    }
    if (select.hasAttribute("aria-describedby")) {
      trigger.setAttribute(
        "aria-describedby",
        select.getAttribute("aria-describedby"),
      );
    }
    if (select.hasAttribute("aria-invalid")) {
      trigger.setAttribute("aria-invalid", select.getAttribute("aria-invalid"));
    }
    if (isDisabled) trigger.disabled = true;
    this.#updateTriggerContent();

    const picker = this.#picker;
    picker.id = `${this.#idPrefix}-picker`;
    trigger.setAttribute("popovertarget", picker.id);

    const listbox = this.#listbox;
    listbox.id = `${this.#idPrefix}-listbox`;
    listbox.setAttribute("tabindex", "0");
    if (this.#multiple) {
      listbox.setAttribute("aria-multiselectable", "true");
    }

    const searchInput = this.#searchInput;
    searchInput.setAttribute("aria-controls", listbox.id);

    const searchLabel = this.querySelector("[data-js-search-label]");
    if (searchLabel) {
      searchLabel.id = `${this.#idPrefix}-search-label`;
      searchInput.setAttribute("aria-labelledby", searchLabel.id);
    }

    this.#setupSearchInstruction(searchInput);

    this.#renderListbox(listbox);

    this.#initialSelections = new Map(
      this.#items.map((item) => [item, item.selected]),
    );
  }

  #setupSearchInstruction(searchInput) {
    const actionLabels = [];

    const clearBtn = this.#clearButton;
    if (clearBtn) {
      actionLabels.push(clearBtn.textContent.trim());
    }

    if (this.#sortButton || this.#selectionFilterCheckbox) {
      actionLabels.push(this.#getMessage("label", "searchInstructionOptions"));
    }

    if (actionLabels.length === 0) return;

    const joiner = this.#getMessage("label", "searchInstructionJoiner");
    const text = this.#getMessage("label", "searchInstruction").replace(
      /\{actions\}/g,
      actionLabels.join(joiner),
    );

    const instruction = document.createElement("span");
    instruction.id = `${this.#idPrefix}-search-instruction`;
    instruction.hidden = true;
    instruction.textContent = text;
    this.appendChild(instruction);

    searchInput.setAttribute("aria-describedby", instruction.id);
  }

  #parseSelectOptions(select) {
    this.#items = [];
    this.#itemsByElement = new WeakMap();
    this.#groups = [];
    this.#originalChildOrder = [];

    const children = select.children;
    for (const child of children) {
      if (child.tagName === "OPTGROUP") {
        const group = {
          label: child.label,
          disabled: child.disabled,
          items: [],
        };
        for (const option of child.children) {
          if (option.tagName === "OPTION") {
            const item = this.#parseOption(option, group);
            group.items.push(item);
            this.#items.push(item);
          }
        }
        this.#groups.push(group);
        this.#originalChildOrder.push({
          type: "group",
          group,
          items: [...group.items],
        });
      } else if (child.tagName === "OPTION") {
        if (child.value === "" && !this.#multiple) {
          this.#placeholderLabel ??= child.label.trim();
          continue;
        }
        const item = this.#parseOption(child, null);
        this.#items.push(item);
        this.#originalChildOrder.push({ type: "item", item });
      }
    }
  }

  #parseOption(option, group) {
    return this.#createItem(
      option.value,
      option.textContent.trim(),
      {
        subLabel: option.dataset.subLabel,
        sortKey: option.dataset.sortKey,
        disabled: option.disabled,
        selected: option.selected && option.value !== "",
      },
      group,
    );
  }

  #renderListbox(listbox) {
    listbox.replaceChildren();
    const isMultiple = this.#multiple;

    if (this.#groups.length > 0) {
      if (this.#sortDirection === "none") {
        this.#renderListboxOriginalOrder(listbox, isMultiple);
      } else {
        this.#renderListboxSorted(listbox, isMultiple);
      }
    } else {
      for (const item of this.#items) {
        listbox.appendChild(this.#createOptionElement(item, isMultiple));
      }
    }
    this.#updateTabStop();
  }

  #renderListboxOriginalOrder(listbox, isMultiple) {
    for (const entry of this.#originalChildOrder) {
      if (entry.type === "item") {
        listbox.appendChild(this.#createOptionElement(entry.item, isMultiple));
      } else {
        listbox.appendChild(this.#createGroupFragment(entry.group, isMultiple));
      }
    }
  }

  #renderListboxSorted(listbox, isMultiple) {
    const ungrouped = this.#items.filter((item) => !item.group);
    for (const item of ungrouped) {
      listbox.appendChild(this.#createOptionElement(item, isMultiple));
    }
    for (const group of this.#groups) {
      listbox.appendChild(this.#createGroupFragment(group, isMultiple));
    }
  }

  #createGroupFragment(group, isMultiple) {
    const fragment = document.createDocumentFragment();

    const groupLabel = document.createElement("div");
    groupLabel.className = "dads-combobox-select__group-label";
    groupLabel.setAttribute("aria-hidden", "true");
    groupLabel.textContent = group.label;
    groupLabel.hidden = group.items.length === 0;
    if (group.disabled) {
      groupLabel.setAttribute("data-disabled", "");
    }
    group.labelElement = groupLabel;
    fragment.appendChild(groupLabel);

    for (const item of group.items) {
      fragment.appendChild(this.#createOptionElement(item, isMultiple, true));
    }

    return fragment;
  }

  #createOptionElement(item, isMultiple, hasGroupIcon = false) {
    const template = this.querySelector("[data-js-option-template]");
    const clone = template.content.firstElementChild.cloneNode(true);

    clone.id = item.id;
    clone.tabIndex = -1;
    clone.setAttribute("data-value", item.value);
    this.#itemsByElement.set(clone, item);

    if (item.disabled) {
      clone.setAttribute("aria-disabled", "true");
    }

    this.#setOptionSelectionState(clone, item.selected);

    if (isMultiple) {
      const checkTemplate = this.querySelector(
        "[data-js-option-check-template]",
      );
      const check = checkTemplate.content.firstElementChild.cloneNode(true);
      clone.insertBefore(check, clone.firstChild);
    }

    if (hasGroupIcon) {
      const iconTemplate = this.querySelector(
        "[data-js-group-child-icon-template]",
      );
      const icon = iconTemplate.content.firstElementChild.cloneNode(true);
      clone.insertBefore(icon, clone.firstChild);
    }

    const labelSlot = clone.querySelector('[data-slot="label"]');
    if (labelSlot) labelSlot.textContent = item.label;

    // Expose membership in each option's name without relying on role="group".
    if (item.group && labelSlot) {
      const groupLabel = document.createElement("span");
      groupLabel.className = "dads-combobox-select__option-group-label";
      groupLabel.textContent = `（${item.group.label}）`;
      labelSlot.after(groupLabel);
    }

    const subLabelSlot = clone.querySelector('[data-slot="subLabel"]');
    if (subLabelSlot) {
      if (item.subLabel) {
        subLabelSlot.textContent = item.subLabel;
      } else {
        subLabelSlot.remove();
      }
    }

    return clone;
  }

  /* --- Event Listeners --- */

  #setupEventListeners() {
    const { signal } = this.#abort;

    // Delegate so replacing the sort button for VoiceOver preserves its listener.
    this.addEventListener(
      "click",
      (e) => {
        const button = e.target.closest("[data-js-sort-button]");
        if (button && button === this.#sortButton) {
          this.#handleSort();
        }
      },
      { signal },
    );

    this.#picker.addEventListener(
      "beforetoggle",
      (e) => this.#handlePickerBeforeToggle(e),
      { signal },
    );

    this.#picker.addEventListener(
      "toggle",
      (e) => this.#handlePickerToggle(e),
      { signal },
    );

    this.#trigger.addEventListener(
      "keydown",
      (e) => this.#handleTriggerKeydown(e),
      { signal },
    );

    this.#searchInput.addEventListener(
      "input",
      (e) => {
        if (!e.isComposing) {
          this.#applyFilters();
        }
      },
      { signal },
    );

    this.#searchInput.addEventListener(
      "compositionend",
      (e) => {
        this.#compositionEndedAt = e.timeStamp;
        this.#applyFilters();
      },
      { signal },
    );

    this.#searchInput.addEventListener(
      "keydown",
      (e) => this.#handleSearchKeydown(e),
      { signal },
    );

    this.#listbox.addEventListener(
      "click",
      (e) => {
        const option = e.target.closest('[role="option"]');
        if (option) this.#handleOptionClick(option);
      },
      { signal },
    );

    this.#listbox.addEventListener(
      "keydown",
      (e) => this.#handleListboxKeydown(e),
      { signal },
    );

    this.#listbox.addEventListener(
      "focusin",
      (e) => {
        if (e.target === this.#listbox) {
          this.#focusInitialOption();
        } else if (e.target.matches('[role="option"]')) {
          this.#updateTabStop(e.target);
        }
      },
      { signal },
    );

    this.#clearButton?.addEventListener("click", () => this.#handleClear(), {
      signal,
    });

    this.#selectionFilterCheckbox?.addEventListener(
      "change",
      () => this.#applyFilters(),
      { signal },
    );

    // Prevent Enter on the selection filter checkbox from submitting the form
    this.#selectionFilterCheckbox?.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter") e.preventDefault();
      },
      { signal },
    );

    this.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "Tab" || !this.#isOpen) return;

        const listbox = this.#listbox;
        const trigger = this.#trigger;

        if (e.shiftKey) {
          if (e.target === trigger) {
            e.preventDefault();
            listbox.focus();
          }
        } else {
          if (listbox.contains(e.target)) {
            e.preventDefault();
            trigger.focus();
          }
        }
      },
      { signal },
    );
  }

  /* --- Picker Open/Close --- */

  #openPicker() {
    if (this.#formDisabled) return;
    this.#picker.showPopover();
  }

  #closePicker() {
    this.#picker.hidePopover();
  }

  // lavで足した動き。Safariは閉じた面を最前面から即座に外すため、
  // 閉じる直前に面の写しを重ねて、写しのほうを薄くする
  #closingPicker = null;

  #handlePickerBeforeToggle(e) {
    this.#closingPicker?.remove();
    this.#closingPicker = null;
    if (e.newState !== "closed" || CSS.supports("overlay", "auto")) return;

    const copy = this.#picker.cloneNode(true);
    for (const element of [copy, ...copy.querySelectorAll("[id], [name]")]) {
      element.removeAttribute("id");
      element.removeAttribute("name");
    }
    copy.popover = "manual";
    copy.inert = true;
    copy.dataset.closing = "";
    this.#picker.after(copy);
    this.#closingPicker = copy;

    const scrollTops = [this.#picker.scrollTop, this.#listbox.scrollTop];
    try {
      this.#fadeClosingPicker(...scrollTops);
    } catch {
      // 閉じる途中に別の面を出せないブラウザでは、閉じ終わってから出す
      this.#picker.addEventListener(
        "toggle",
        () => copy.isConnected && this.#fadeClosingPicker(...scrollTops),
        { once: true },
      );
    }
  }

  #fadeClosingPicker(pickerScrollTop, listboxScrollTop) {
    const copy = this.#closingPicker;
    copy.showPopover();
    copy.scrollTop = pickerScrollTop;
    copy.querySelector(".dads-combobox-select__listbox").scrollTop = listboxScrollTop;

    const style = getComputedStyle(copy);
    const motion = Number.parseFloat(style.getPropertyValue("--lav-motion"));
    copy.animate(
      { opacity: [1, 0], scale: ["1 1", `1 ${1 - 0.12 * motion}`] },
      {
        duration: readDuration(style, "--lav-duration-base"),
        easing: style.getPropertyValue("--lav-ease-in-out").trim(),
        fill: "forwards",
      },
    ).onfinish = () => copy.remove();
  }

  #handlePickerToggle(e) {
    if (e.newState === "open") {
      this.#trigger.setAttribute("aria-expanded", "true");
      this.#searchInput.value = "";
      this.#applyFilters();
      this.#startPositioning();
      this.#scrollToInitialSelection();
      this.#searchInput.focus();
    } else {
      this.#trigger.setAttribute("aria-expanded", "false");
      this.#updateTabStop();
      this.#cleanupPositioning?.();
    }
  }

  #startPositioning() {
    this.#cleanupPositioning?.();

    const trigger = this.#trigger;
    const picker = this.#picker;
    const listbox = this.#listbox;
    const viewport = document.documentElement;
    const offsetY = ComboboxSelect.#PICKER_OFFSET_Y;
    const margin = ComboboxSelect.#PICKER_VIEWPORT_MARGIN;
    const alignEnd = picker.dataset.pickerAlign === "end";
    const rowHeights = ComboboxSelect.#OPTION_ROW_HEIGHT_REM;
    const rowHeightRem =
      rowHeights.get(picker.dataset.size) ?? rowHeights.get("lg");
    const borders =
      Number.parseFloat(getComputedStyle(picker).borderBottomWidth) +
      Number.parseFloat(getComputedStyle(listbox).borderTopWidth);
    const getEdge = (rect, below) =>
      below ? rect.bottom + offsetY : rect.top - offsetY;
    let opensBelow = true;
    let viewportWidth;
    let viewportHeight;
    let width;
    let minHeight;
    let triggerWidth;
    let offsetFromTrigger;

    // ここから下の位置決めは、lavでデジタル庁の元のコードから変えている。
    // 元は画面に固定した面をスクロールのたびに置き直すため、高さが変わり、
    // スマートフォンではボタンから遅れて動く。ページに置いて一緒に流す。
    const place = () => {
      const page = viewport.getBoundingClientRect();
      const rect = trigger.getBoundingClientRect();
      picker.style.left = `${rect.left - page.left + offsetFromTrigger.x}px`;
      picker.style.top = `${rect.top - page.top + offsetFromTrigger.y}px`;
    };

    const updatePosition = (rect) => {
      const innerHeight = viewportHeight - margin * 2;
      const alignedLeft = alignEnd ? rect.right - width : rect.left;
      const left = clamp(alignedLeft, margin, viewportWidth - margin - width);
      const scrollPanel = innerHeight < minHeight;
      const triggerEdge = getEdge(rect, opensBelow);
      const edge = scrollPanel
        ? clamp(triggerEdge, margin, viewportHeight - margin)
        : triggerEdge;
      const space = opensBelow ? viewportHeight - margin - edge : edge - margin;
      // Exclude the trigger so the panel height stays capped as it scrolls offscreen.
      const maxHeight = scrollPanel
        ? innerHeight
        : Math.max(
            minHeight,
            Math.min(space, innerHeight - rect.height - offsetY),
          );

      picker.toggleAttribute("data-scroll-panel", scrollPanel);
      offsetFromTrigger = { x: left - rect.left, y: edge - rect.top };
      place();
      picker.style.maxHeight = `${Math.max(0, maxHeight)}px`;
      // ボタンのある側から伸び縮みさせる
      picker.style.transformOrigin = opensBelow ? "50% 0" : "50% 100%";
      // Use the rendered height so filtering can move the panel without remeasuring it.
      picker.style.translate = opensBelow
        ? `0 min(0px, calc(${space}px - 100%))`
        : `0 max(-100%, ${-space}px)`;
    };

    const measureAndPosition = (initial = false) => {
      const rect = trigger.getBoundingClientRect();
      viewportWidth = viewport.getBoundingClientRect().width;
      viewportHeight = viewport.clientHeight;
      triggerWidth = rect.width;
      width = Math.min(
        Math.max(ComboboxSelect.#PICKER_MIN_WIDTH, rect.width),
        Math.max(0, viewportWidth - margin * 2),
      );
      const widthStyle = `${width}px`;
      if (picker.style.width !== widthStyle) picker.style.width = widthStyle;

      const rootFontSize = Number.parseFloat(
        getComputedStyle(viewport).fontSize,
      );
      const rowHeight = rowHeightRem * rootFontSize;
      // Measuring up to the listbox includes wrapping and the controls' negative margin.
      const controlsHeight =
        listbox.getBoundingClientRect().top -
        picker.getBoundingClientRect().top +
        picker.scrollTop +
        borders;
      minHeight = controlsHeight + rowHeight * 3;
      // Choose the direction once per opening, even if the available space changes.
      if (initial) {
        opensBelow =
          getPickerPlacement(
            viewportHeight - margin - getEdge(rect, true),
            getEdge(rect, false) - margin,
            controlsHeight + rowHeight * 5,
          ) === "bottom";
      }
      updatePosition(rect);
    };

    measureAndPosition(true);
    picker.setAttribute("data-positioned", "");

    const controller = new AbortController();
    const listenerOptions = { passive: true, signal: controller.signal };
    // ページのスクロールでは値が変わらない。途中の枠だけが動いたときに追いかける
    const handleScroll = (event) => {
      if (event.target instanceof Node && picker.contains(event.target)) return;
      place();
    };
    // 面の高さと向きを決め直すのは、幅が変わったときだけにする。
    // スマートフォンでは、スクロール中にアドレスバーが縮んで画面の高さが変わる
    const handleResize = () => {
      const rect = trigger.getBoundingClientRect();
      if (
        viewport.getBoundingClientRect().width !== viewportWidth ||
        rect.width !== triggerWidth
      ) {
        measureAndPosition();
        return;
      }
      if (!picker.hasAttribute("data-scroll-panel")) {
        offsetFromTrigger.y = getEdge(rect, opensBelow) - rect.top;
      }
      place();
    };
    window.addEventListener("scroll", handleScroll, {
      ...listenerOptions,
      capture: true,
    });
    window.addEventListener("resize", handleResize, listenerOptions);
    const observer = new ResizeObserver(handleResize);
    observer.observe(viewport, { box: "border-box" });
    observer.observe(trigger, { box: "border-box" });

    this.#cleanupPositioning = () => {
      controller.abort();
      observer.disconnect();
      picker.removeAttribute("data-positioned");
      picker.removeAttribute("data-scroll-panel");
      picker.style.maxHeight = "";
      picker.style.translate = "";
      this.#cleanupPositioning = null;
    };
  }

  /* --- Keyboard Handlers --- */

  #handleTriggerKeydown(e) {
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        this.#openPicker();
        break;
    }
  }

  #handleSearchKeydown(e) {
    if (e.isComposing) return;
    if (Math.abs(e.timeStamp - this.#compositionEndedAt) < 100) return;

    switch (e.key) {
      case "ArrowDown":
      case "Enter": {
        e.preventDefault();
        this.#focusInitialOption();
        break;
      }
    }
  }

  #focusInitialOption() {
    const visibleOptions = this.#getVisibleOptions();
    if (visibleOptions.length === 0) {
      this.#listbox.focus();
      return;
    }
    const initial = this.#getInitialActiveOption(visibleOptions);
    this.#focusOption(initial);
  }

  #handleListboxKeydown(e) {
    if (e.isComposing) return;

    const visibleOptions = this.#getVisibleOptions();

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        const currentIndex = visibleOptions.indexOf(document.activeElement);
        if (currentIndex < visibleOptions.length - 1) {
          const next = visibleOptions[currentIndex + 1];
          this.#focusOption(next);
        }
        return;
      }
      case "ArrowUp": {
        e.preventDefault();
        const currentIndex = visibleOptions.indexOf(document.activeElement);
        if (currentIndex > 0) {
          const prev = visibleOptions[currentIndex - 1];
          this.#focusOption(prev);
        } else {
          // At first item — return focus to search field
          this.#searchInput.focus();
        }
        return;
      }
      case "Home": {
        e.preventDefault();
        if (visibleOptions.length > 0) {
          this.#focusOption(visibleOptions[0]);
        }
        return;
      }
      case "End": {
        e.preventDefault();
        if (visibleOptions.length > 0) {
          const last = visibleOptions[visibleOptions.length - 1];
          this.#focusOption(last);
        }
        return;
      }
      case "Enter":
      case " ": {
        e.preventDefault();
        const activeOption = document.activeElement;
        if (visibleOptions.includes(activeOption)) {
          this.#handleOptionClick(activeOption);
        }
        return;
      }
    }

    // Text input: transfer focus and input to search field
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const searchInput = this.#searchInput;
      searchInput.value += e.key;
      searchInput.focus();
      // Trigger filtering
      this.#applyFilters();
    }
  }

  /* --- Option Selection --- */

  #handleOptionClick(optionEl) {
    if (optionEl.getAttribute("aria-disabled") === "true") return;

    const item = this.#itemsByElement.get(optionEl);
    if (!item) return;

    const changed = this.#multiple || !item.selected;
    if (this.#multiple) {
      item.selected = !item.selected;
      this.#setOptionSelectionState(optionEl, item.selected);

      // Replace the option to prompt a state announcement, preserving search highlights and attributes.
      item.id = `${this.#idPrefix}-option-${Math.random().toString(36).slice(-6)}`;
      const replacement = optionEl.cloneNode(true);
      replacement.id = item.id;
      this.#itemsByElement.set(replacement, item);
      optionEl.replaceWith(replacement);
      this.#focusOption(replacement);
    } else {
      for (const i of this.#items) {
        i.selected = false;
      }
      item.selected = true;
      this.#syncOptionElements();
    }

    this.#updateTriggerContent();
    this.#syncFormValue();
    if (!this.#multiple) this.#closePicker();
    if (changed) this.#dispatchInputAndChange();
  }

  #handleClear() {
    const changed = this.#items.some((item) => item.selected);
    for (const item of this.#items) {
      item.selected = false;
    }

    this.#syncOptionElements();
    this.#updateTriggerContent();
    this.#syncFormValue();
    this.#closePicker();
    if (changed) this.#dispatchInputAndChange();
  }

  #dispatchInputAndChange() {
    const options = { bubbles: true };
    this.dispatchEvent(new InputEvent("input", options));
    this.dispatchEvent(new Event("change", options));
  }

  /* --- Sorting --- */

  #handleSort() {
    const cycle = { none: "asc", asc: "desc", desc: "none" };
    this.#sortDirection = cycle[this.#sortDirection];
    this.#sortItems();
    this.#renderListbox(this.#listbox);
    this.#applyFilters();
    this.#updateSortIcon();
    this.#sortButton.focus();
  }

  #updateSortIcon() {
    const sortBtn = this.#sortButton;
    if (!sortBtn) return;

    sortBtn.setAttribute("data-sort", this.#sortDirection);

    const icon = sortBtn.querySelector("svg[role='img']");
    if (icon) {
      const keys = { none: "sortNone", asc: "sortAsc", desc: "sortDesc" };
      icon.setAttribute(
        "aria-label",
        this.#getMessage("label", keys[this.#sortDirection]),
      );
    }

    // Workaround for Safari + VoiceOver reading bug
    sortBtn.replaceWith(sortBtn.cloneNode(true));
  }

  #sortItems() {
    const originalItems = this.#originalChildOrder.flatMap((entry) =>
      entry.type === "group" ? entry.items : [entry.item],
    );
    this.#items = sortOptions(this.#items, originalItems, this.#sortDirection);
    for (const group of this.#groups) {
      group.items = this.#items.filter((item) => item.group === group);
    }
  }

  /* --- Filtering --- */

  #applyFilters() {
    const query = this.#searchInput.value.trim().toLowerCase();
    const showSelectedOnly = this.#selectionFilterCheckbox?.checked || false;
    const listbox = this.#listbox;
    const focusedOption = document.activeElement;
    const hadListboxFocus = listbox.contains(focusedOption);

    for (const nr of listbox.querySelectorAll(
      ".dads-combobox-select__no-results",
    )) {
      nr.remove();
    }

    const options = listbox.querySelectorAll(':scope > [role="option"]');
    const totalVisibleCount = this.#filterOptions(
      options,
      query,
      showSelectedOnly,
    );

    const visibleGroups = new Set();
    for (const option of options) {
      if (!option.hidden) {
        visibleGroups.add(this.#itemsByElement.get(option)?.group);
      }
    }
    for (const group of this.#groups) {
      group.labelElement.hidden = !visibleGroups.has(group);
    }

    if (totalVisibleCount === 0) {
      listbox.appendChild(this.#createNoResultsElement());
    }

    const visibleOptions = this.#getVisibleOptions();
    const current = visibleOptions.includes(focusedOption)
      ? focusedOption
      : null;
    this.#updateTabStop(current);
    if (hadListboxFocus && !current) this.#focusInitialOption();

    this.#scheduleSearchResultsAnnounce(totalVisibleCount);
  }

  #filterOptions(options, query, showSelectedOnly) {
    let visibleCount = 0;

    for (const opt of options) {
      const item = this.#itemsByElement.get(opt);
      if (!item) continue;

      if (matchesOption(item, query, showSelectedOnly)) {
        opt.removeAttribute("hidden");
        this.#highlightMatch(opt, item.label, query);
        visibleCount++;
      } else {
        opt.setAttribute("hidden", "");
      }
    }

    return visibleCount;
  }

  #scheduleSearchResultsAnnounce(count) {
    clearTimeout(this.#announceTimer);
    this.#announceTimer = window.setTimeout(() => {
      const announcer = this.#searchResultsAnnouncer;
      if (!announcer) return;
      const template = this.#getMessage("announce", "searchResults");
      announcer.textContent = "";
      this.#announceTimer = window.setTimeout(() => {
        announcer.textContent = template.replace(/\{count\}/g, String(count));
        this.#announceTimer = window.setTimeout(() => {
          announcer.textContent = "";
        }, 1000);
      }, 50);
    }, 300);
  }

  #highlightMatch(optionEl, label, query) {
    const labelEl = optionEl.querySelector(
      ".dads-combobox-select__option-label",
    );
    if (!labelEl) return;

    const index = query ? label.toLowerCase().indexOf(query) : -1;
    if (index === -1) {
      labelEl.textContent = label;
      return;
    }

    const fragment = document.createDocumentFragment();
    fragment.append(
      label.slice(0, index),
      Object.assign(document.createElement("mark"), {
        textContent: label.slice(index, index + query.length),
      }),
      label.slice(index + query.length),
    );
    labelEl.replaceChildren(fragment);
  }

  #createNoResultsElement() {
    const noResults = document.createElement("div");
    noResults.id = `${this.#idPrefix}-no-results`;
    noResults.className = "dads-combobox-select__no-results";
    noResults.setAttribute("role", "option");
    noResults.tabIndex = -1;
    noResults.setAttribute("aria-disabled", "true");
    noResults.textContent = this.#getMessage("label", "noResults");
    return noResults;
  }

  /* --- Option Focus Management (roving tabindex) --- */

  #focusOption(option) {
    option.focus({ preventScroll: true });
    this.#scrollOptionIntoView(option);
  }

  #updateTabStop(option = null) {
    const initial =
      option ?? this.#getInitialActiveOption(this.#getVisibleOptions());
    for (const opt of this.#listbox.querySelectorAll('[role="option"]')) {
      opt.tabIndex = opt === initial ? 0 : -1;
    }
    // Keep an empty listbox reachable until the no-results option is rendered.
    this.#listbox.tabIndex = initial ? -1 : 0;
  }

  #getInitialActiveOption(visibleOptions) {
    const selected = visibleOptions.find(
      (opt) => opt.getAttribute("aria-selected") === "true",
    );
    if (selected) return selected;
    return visibleOptions[0];
  }

  #scrollOptionIntoView(option) {
    option.scrollIntoView({ block: "nearest" });
  }

  #scrollToInitialSelection() {
    const visibleOptions = this.#getVisibleOptions();
    if (visibleOptions.length === 0) return;
    const initial = this.#getInitialActiveOption(visibleOptions);
    this.#scrollOptionIntoView(initial);
  }

  /* --- Trigger Content Update --- */

  #updateTriggerContent() {
    const trigger = this.#trigger;
    const existingLabel = trigger.querySelector(
      ".dads-combobox-select__trigger-label",
    );
    const existingChips = trigger.querySelector(
      ".dads-combobox-select__trigger-chips",
    );
    if (existingLabel) existingLabel.remove();
    if (existingChips) existingChips.remove();

    const selectedItems = this.#selectedItems;

    if (selectedItems.length === 0) {
      const label = document.createElement("span");
      label.className = "dads-combobox-select__trigger-label";
      label.setAttribute("data-placeholder", "");
      label.textContent =
        this.dataset.labelPlaceholder ||
        this.#placeholderLabel ||
        this.#getMessage("label", "placeholder");
      trigger.appendChild(label);
    } else {
      const chips = document.createElement("span");
      chips.className = "dads-combobox-select__trigger-chips";
      for (const item of selectedItems) {
        const chip = document.createElement("span");
        chip.textContent = item.label;
        chips.appendChild(document.createTextNode(" "));
        chips.appendChild(chip);
      }
      trigger.appendChild(chips);
    }
  }

  /* --- Sync --- */

  #syncFormValue() {
    if (!this.#internals) return;

    const selectedItems = this.#selectedItems;

    if (this.#multiple) {
      const formData = new FormData();
      const name = this.name;
      if (name) {
        for (const item of selectedItems) {
          formData.append(name, item.value);
        }
      }
      this.#internals.setFormValue(formData);
    } else {
      const value = selectedItems.length > 0 ? selectedItems[0].value : "";
      this.#internals.setFormValue(value);
    }

    this.#updateValidity();
  }

  #updateValidity() {
    if (!this.#internals) return;

    if (!this.required) {
      this.#internals.setValidity({});
      return;
    }

    const hasSelection = this.#items.some((i) => i.selected);
    if (hasSelection) {
      this.#internals.setValidity({});
    } else {
      this.#internals.setValidity(
        { valueMissing: true },
        this.#getMessage("error", "valueMissing"),
        this.#trigger,
      );
    }
  }

  #setOptionSelectionState(optionEl, selected) {
    optionEl.setAttribute("aria-selected", String(selected));
    // Keep the state in the accessible name too, accepting duplicate announcements.
    const checkState = optionEl.querySelector('[data-slot="checkState"]');
    if (checkState) {
      checkState.textContent = selected
        ? this.#getMessage("label", this.#multiple ? "checked" : "selected")
        : "";
    }
  }

  #syncOptionElements() {
    for (const opt of this.#listbox.querySelectorAll('[role="option"]')) {
      const item = this.#itemsByElement.get(opt);
      if (!item) continue;
      this.#setOptionSelectionState(opt, item.selected);
    }
  }

  /* --- Visible Options Helper --- */

  #getVisibleOptions() {
    return Array.from(
      this.#listbox.querySelectorAll('[role="option"]:not([hidden])'),
    );
  }

  /* --- Message Helper --- */

  #getMessage(category, key) {
    const datasetKey = `${category}${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    const dataValue = this.dataset[datasetKey];
    if (dataValue) return dataValue;
    return ComboboxSelect.#MESSAGES[category]?.[key] || "";
  }

  /* --- DOM Getters --- */

  get #trigger() {
    return this.querySelector("[data-js-trigger]");
  }

  get #picker() {
    return this.querySelector("[data-js-picker]");
  }

  get #searchInput() {
    return this.querySelector("[data-js-search-input]");
  }

  get #listbox() {
    return this.querySelector("[data-js-listbox]");
  }

  get #clearButton() {
    return this.querySelector("[data-js-clear-button]");
  }

  get #sortButton() {
    return this.querySelector("[data-js-sort-button]");
  }

  get #selectionFilterCheckbox() {
    return this.querySelector("[data-js-selection-filter]");
  }

  get #searchResultsAnnouncer() {
    return this.querySelector("[data-js-search-results-announcer]");
  }

  get #selectedItems() {
    return this.#items.filter((i) => i.selected);
  }

  get name() {
    return this.getAttribute("name") || "";
  }

  set name(value) {
    this.setAttribute("name", value);
  }

  get required() {
    return this.hasAttribute("required");
  }

  set required(value) {
    this.toggleAttribute("required", Boolean(value));
  }

  get #isOpen() {
    return this.#picker?.matches(":popover-open");
  }
}

customElements.define("dads-combobox-select", ComboboxSelect);

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

/** DOMに依存しない検索・選択済みフィルターの判定。 */
function matchesOption(item, query, showSelectedOnly) {
  const normalizedQuery = query.trim().toLowerCase();
  return (
    (!normalizedQuery ||
      item.label.toLowerCase().includes(normalizedQuery) ||
      (item.sortKey || "").toLowerCase().includes(normalizedQuery)) &&
    (!showSelectedOnly || item.selected)
  );
}

/** 元の項目の同一性とグループ順を保ち、入力配列を変更せず並び替える。 */
function sortOptions(items, originalItems, direction) {
  if (direction === "none") {
    const order = new Map(originalItems.map((item, index) => [item, index]));
    return [...items].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  }

  const collator = new Intl.Collator("ja", {
    sensitivity: "base",
    numeric: true,
  });
  const sign = direction === "asc" ? 1 : -1;
  const compare = (a, b) =>
    sign * collator.compare(a.sortKey || a.label, b.sortKey || b.label);
  const groups = [...new Set(originalItems.map((item) => item.group))].filter(
    Boolean,
  );
  return [
    ...items.filter((item) => !item.group).sort(compare),
    ...groups.flatMap((group) =>
      items.filter((item) => item.group === group).sort(compare),
    ),
  ];
}

/** 下側を優先し、最低高さを確保できなければ空きの大きい側を使う。 */
function getPickerPlacement(spaceBelow, spaceAbove, minHeight) {
  const fitsBelow = spaceBelow >= minHeight;
  const fitsAbove = spaceAbove >= minHeight;
  return fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove)
    ? "bottom"
    : "top";
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}
return { ComboboxSelect, matchesOption, sortOptions, getPickerPlacement };
})();

const { DatePicker } = (() => {
class DatePicker extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupEventListeners() {
    const { signal } = this.#abort;
    if (this.#isConsolidated) {
      if (this.#yearInput) {
        this.#yearInput.addEventListener(
          "keydown",
          (e) => this.#handleInputKeydown(e, "year"),
          { signal },
        );
      }
      if (this.#monthInput) {
        this.#monthInput.addEventListener(
          "keydown",
          (e) => this.#handleInputKeydown(e, "month"),
          { signal },
        );
      }
      if (this.#dayInput) {
        this.#dayInput.addEventListener(
          "keydown",
          (e) => this.#handleInputKeydown(e, "day"),
          { signal },
        );
      }
    }

    if (this.#isCalendar) {
      this.addEventListener(
        "date-selected",
        (e) => this.#handleDateSelected(e),
        { signal },
      );
      this.#calendarButton.addEventListener(
        "click",
        () => this.#toggleCalendar(),
        { signal },
      );
      this.#calendarPopover.addEventListener(
        "keydown",
        (e) => this.#handlePopoverKeydown(e),
        { signal },
      );
      this.#backdrop.addEventListener("click", () => this.#closeCalendar(), {
        signal,
      });
    }
  }

  #handleDateSelected(e) {
    const { date } = e.detail;
    this.#syncToInputs(date);
    this.#closeCalendar();
  }

  #clearInputs() {
    if (this.#yearInput) this.#yearInput.value = "";
    if (this.#monthInput) this.#monthInput.value = "";
    if (this.#dayInput) this.#dayInput.value = "";
  }

  #syncToInputs(date) {
    if (!date) {
      this.#clearInputs();
      return;
    }
    if (this.#yearInput) {
      this.#yearInput.value = String(date.getFullYear()).padStart(4, "0");
    }
    if (this.#monthInput) {
      this.#monthInput.value = String(date.getMonth() + 1).padStart(2, "0");
    }
    if (this.#dayInput) {
      this.#dayInput.value = String(date.getDate()).padStart(2, "0");
    }
  }

  #toggleCalendar() {
    if (this.#isCalendarOpen) {
      this.#closeCalendar();
    } else {
      this.#openCalendar();
    }
  }

  #openCalendar() {
    const year = this.#yearInput
      ? Number.parseInt(this.#yearInput.value)
      : null;
    const month = this.#monthInput
      ? Number.parseInt(this.#monthInput.value)
      : null;
    const day = this.#dayInput ? Number.parseInt(this.#dayInput.value) : null;

    this.#calendar.setSelectedDate(new Date(year, month - 1, day));

    if (year && month && !Number.isNaN(year) && !Number.isNaN(month)) {
      this.#calendar.setDisplayMonth(year, month - 1);
    }

    this.#calendarPopover.style.display = "block";
    this.#calendarButton.setAttribute("aria-expanded", "true");
    this.#calendar.focus();
  }

  #closeCalendar() {
    this.#calendarPopover.style.display = "none";
    this.#calendarButton.setAttribute("aria-expanded", "false");
    this.#calendarButton.focus();
  }

  #handleInputKeydown(e, fieldType) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const input = e.target;
      const cursorPosition = input.selectionStart;
      const isAtStart = cursorPosition === 0;
      const isAtEnd = cursorPosition === input.value.length;

      if (e.key === "ArrowLeft" && isAtStart) {
        e.preventDefault();
        this.#focusPreviousField(fieldType);
      } else if (e.key === "ArrowRight" && isAtEnd) {
        e.preventDefault();
        this.#focusNextField(fieldType);
      }
    }
  }

  #focusPreviousField(currentField) {
    if (currentField === "month" && this.#yearInput) {
      this.#yearInput.focus();
    } else if (currentField === "day" && this.#monthInput) {
      this.#monthInput.focus();
    }
  }

  #focusNextField(currentField) {
    if (currentField === "year" && this.#monthInput) {
      this.#monthInput.focus();
    } else if (currentField === "month" && this.#dayInput) {
      this.#dayInput.focus();
    }
  }

  #handlePopoverKeydown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      this.#closeCalendar();
      return;
    }

    if (e.key === "Tab") {
      const focusableElements = this.#getFocusableElements();
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    }
  }

  #getFocusableElements() {
    const selectors = [
      "button:not([disabled])",
      "select:not([disabled])",
      '[tabindex]:not([tabindex="-1"])',
    ].join(",");

    return Array.from(this.#calendarPopover.querySelectorAll(selectors));
  }

  get #isCalendar() {
    return Boolean(this.#calendarButton);
  }

  get #isCalendarOpen() {
    return this.#calendarButton.getAttribute("aria-expanded") === "true";
  }

  get #isConsolidated() {
    return this.getAttribute("data-type") === "consolidated";
  }

  get #yearInput() {
    return this.querySelector("[data-js-year-input]");
  }

  get #monthInput() {
    return this.querySelector("[data-js-month-input]");
  }

  get #dayInput() {
    return this.querySelector("[data-js-day-input]");
  }

  get #calendarButton() {
    return this.querySelector("[data-js-calendar-button]");
  }

  get #calendarPopover() {
    return this.querySelector("[data-js-calendar-popover]");
  }

  get #calendar() {
    return this.querySelector("[data-js-calendar]");
  }

  get #backdrop() {
    return this.querySelector("[data-js-backdrop]");
  }
}

customElements.define("dads-date-picker", DatePicker);
return { DatePicker };
})();

(() => {
/*
 * 日付ピッカーの動き。date-picker.js と一緒に読み込むだけで動く。
 * - カレンダーを、動き終わってから閉じる
 * - カレンダーが画面の右にはみ出すときは、左へずらす
 * - 選んだ日付を、年、月、日の順に入力欄へ落とす
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

function open(popover) {
  popover.removeAttribute("data-closing");
  popover.style.left = "";
  const overflow =
    popover.getBoundingClientRect().right + 8 - document.documentElement.offsetWidth;
  if (overflow > 0) popover.style.left = `${-overflow}px`;
}

async function closeSmoothly(button, popover) {
  const calendar = popover.querySelector(".dads-calendar");
  popover.toggleAttribute("data-closing", true);
  popover.style.display = "block";
  const animations = calendar.getAnimations();
  await Promise.allSettled(animations.map((animation) => animation.finished));

  // 閉じる途中で開き直されたら、何もしない
  const isCurrent = calendar.getAnimations().every((animation) => animations.includes(animation));
  if (button.getAttribute("aria-expanded") === "true" || !isCurrent) return;
  popover.style.display = "none";
  popover.removeAttribute("data-closing");
}

const observer = new MutationObserver((records) => {
  for (const button of new Set(records.map(({ target }) => target))) {
    const popover = button
      .closest(".dads-date-picker")
      ?.querySelector(".dads-date-picker__calendar-popover");
    if (!popover || !button.matches(".dads-date-picker__calendar-button")) continue;
    if (button.getAttribute("aria-expanded") === "true") open(popover);
    else if (!popover.hasAttribute("data-closing")) closeSmoothly(button, popover);
  }
});

observer.observe(document, { subtree: true, attributeFilter: ["aria-expanded"] });

document.addEventListener("date-selected", ({ target, detail }) => {
  const picker = target.closest(".dads-date-picker");
  if (!picker || !detail.date) return;

  const style = getComputedStyle(picker);
  const motion = Number.parseFloat(style.getPropertyValue("--lav-motion"));
  const inputs = picker.querySelectorAll(
    ".dads-date-picker__input, .dads-date-picker__separated-input",
  );
  inputs.forEach((input, index) => {
    input.animate(
      { opacity: [0, 1], translate: [`0 ${-10 * motion}px`, "0 0"] },
      {
        duration: readDuration(style, "--lav-duration-slow") * 0.8,
        delay: index * 70 * motion,
        easing: style.getPropertyValue("--lav-ease-spring").trim(),
        fill: "backwards",
      },
    );
  });
});
})();

const { closeDialog } = (() => {
/*
 * ドロワーとモーダルダイアログを、閉じる動きが終わってから閉じる。
 * iPhoneのSafariは閉じた <dialog> をその場で消すので、CSSだけでは閉じる動きが見えない。
 * 読み込むだけで、command="close" のボタンとEscキーに反応する。
 * 自分のコードから閉じるときは、dialog.close() の代わりに closeDialog(dialog) を呼ぶ。
 */

async function closeDialog(dialog, returnValue) {
  if (!dialog.open || dialog.hasAttribute("data-closing")) return;
  dialog.setAttribute("data-closing", "");
  await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
  dialog.close(returnValue);
  // 閉じたあとの画面が出てから外す。先に外すと、CSSの閉じる動きがもう一度始まる
  requestAnimationFrame(() => {
    requestAnimationFrame(() => dialog.removeAttribute("data-closing"));
  });
}

function handleRequest(event) {
  if (event.defaultPrevented) return;
  event.preventDefault();
  closeDialog(event.currentTarget, event.source?.getAttribute("value") ?? undefined);
}

// どちらのイベントも親には伝わらないので、document で先に受け取り、
// 使う側の処理がすべて終わってから動くように、対象の最後に付ける
for (const type of ["command", "cancel"]) {
  document.addEventListener(
    type,
    (event) => {
      if (!event.target.matches(".dads-drawer, .dads-modal-dialog")) return;
      if (type === "command" && !["close", "request-close"].includes(event.command)) return;
      event.target.addEventListener(type, handleRequest, { once: true });
    },
    true,
  );
}
return { closeDialog };
})();

const { FileUpload, parseSize, formatSize, formatSizeWithDiff, parseAcceptAttribute, getFileExtension, isFileTypeAllowed } = (() => {
class FileUpload extends HTMLElement {
  /**
   * @typedef {Object} FileInfo
   * @property {string} id
   * @property {string} name
   * @property {number} size
   * @property {boolean} isExisting
   * @property {HTMLElement} element
   * @property {File} [file]
   * @property {string[]} [errors]
   */
  /** @type {FileInfo[]} */
  files = [];

  /** @type {string[]} */
  errors = [];

  #timers = {};
  #dragCounter = 0;
  #viewportOverlay = null;
  #abort = null;

  static get defaultMessages() {
    return {
      error: {
        maxFiles: "選択できるファイル数が上限を超過しています。",
        maxTotalSize: "選択できるファイルサイズの合計が上限を超過しています。",
        invalidType: "許可されていないファイル形式です。",
        maxFileSize: "ファイルサイズが上限を超過しています。",
        hasFileErrors:
          "選択したファイルにエラーがあります。該当ファイルをチェックしてください。",
      },
      announce: {
        dropAvailable: "ここにドロップできます。",
        dropUnavailable: "ドロップエリア外。",
      },
      label: {
        selectedFiles:
          "選択中：{count}個、{sizeFormatted}（{sizeBytes}バイト）",
      },
    };
  }

  connectedCallback() {
    this.#abort = new AbortController();

    this.#viewportOverlay = this.querySelector("[data-js-viewport-overlay]");
    this.#setViewportOverlayLabel();
    if (this.#viewportOverlay) {
      document.body.appendChild(this.#viewportOverlay);
    }

    this.#loadExistingFiles();
    this.#setupEventListeners();
    this.#updateUI();
  }

  disconnectedCallback() {
    this.#abort.abort();
    this.#clearAllTimers();

    if (this.#viewportOverlay) {
      this.appendChild(this.#viewportOverlay);
    }
  }

  addFiles(files) {
    const filesToAdd = this.#isMultiple ? files : files.slice(0, 1);

    if (!this.#isMultiple && this.files.length > 0) {
      this.files.forEach((file) => {
        if (file.element) {
          file.element.remove();
        }
      });
      this.files = [];
    }

    const newFiles = filesToAdd.map((file) => ({
      id: `file-${Math.random().toString(36).slice(-8)}`,
      file: file,
      name: file.name,
      size: file.size,
      isExisting: false,
      errors: [],
    }));

    this.files.push(...newFiles);
    this.#validateFiles();
    this.#updateUI();
  }

  removeFile(fileId) {
    const index = this.files.findIndex((f) => f.id === fileId);
    if (index === -1) return;

    const file = this.files[index];
    if (file.element) {
      file.element.remove();
    }
    this.files.splice(index, 1);
    this.#validateFiles();
    this.#updateUI();
  }

  #clearAllTimers() {
    for (const key in this.#timers) {
      clearTimeout(this.#timers[key]);
      clearInterval(this.#timers[key]);
    }
    this.#timers = {};
  }

  #setupEventListeners() {
    const signal = this.#abort.signal;

    this.#selectButton.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        this.#fallbackInput.click();
      },
      { signal },
    );

    this.#fallbackInput.addEventListener(
      "change",
      (e) => {
        const files = Array.from(e.target.files || []);
        this.addFiles(files);
        this.#fallbackInput.value = "";
        this.#selectButton.focus();
      },
      { signal },
    );

    const dropZone = this.#dropArea || this.#selectButton;

    dropZone.addEventListener(
      "dragenter",
      () => {
        this.#dragCounter++;
        if (this.#dragCounter === 1) {
          dropZone.setAttribute("data-dragover", "true");
          this.#startDropAnnounce();
        }
      },
      { signal },
    );

    dropZone.addEventListener(
      "dragover",
      (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        this.#resetDropZoneDragOverTimeout(dropZone);
      },
      { signal },
    );

    dropZone.addEventListener(
      "dragleave",
      () => {
        this.#dragCounter--;
        if (this.#dragCounter === 0) {
          dropZone.removeAttribute("data-dragover");
          this.#stopDropAnnounce();
          this.#announceText(
            this.#getMessage("announce", "dropUnavailable"),
            true,
          );
        }
      },
      { signal },
    );

    dropZone.addEventListener(
      "drop",
      (e) => {
        e.preventDefault();
        this.#dragCounter = 0;
        dropZone.removeAttribute("data-dragover");
        this.#stopDropAnnounce();

        const files = Array.from(e.dataTransfer?.files || []);
        this.addFiles(files);
        this.#selectButton.focus();
      },
      { signal },
    );

    document.addEventListener(
      "dragover",
      (e) => {
        if (!this.#hasFiles(e)) return;

        if (this.#dropAreaSize === "viewport" && this.#isDropAreaInViewport) {
          e.preventDefault();
          this.#showViewportOverlay();
        }

        this.#resetWindowDragOverTimeout();
      },
      { signal },
    );

    document.addEventListener(
      "drop",
      () => {
        this.#resetWindowDropArea();
      },
      { signal },
    );

    this.#viewportOverlay?.addEventListener(
      "dragover",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.#resetWindowDragOverTimeout();
        e.dataTransfer.dropEffect = "copy";
      },
      { signal },
    );

    this.#viewportOverlay?.addEventListener(
      "drop",
      (e) => {
        e.preventDefault();
        this.#resetWindowDropArea();

        const files = Array.from(e.dataTransfer?.files || []);
        this.addFiles(files);
        this.#selectButton.focus();
      },
      { signal },
    );

    // Remove button delegation
    this.addEventListener(
      "click",
      ({ target }) => {
        if (!target.closest("[data-js-remove-button]")) return;

        const listItem = target.closest("li");
        const fileId = listItem?.dataset.id;
        const fileIndex = this.files.findIndex((f) => f.id === fileId);

        this.removeFile(fileId);
        this.#focusAfterFileRemoval(fileIndex);
      },
      { signal },
    );
  }

  #startDropAnnounce() {
    this.#stopDropAnnounce();

    const message = this.#getMessage("announce", "dropAvailable");

    this.#announceText(message, true);

    this.#timers.drop = setInterval(() => {
      this.#announceText(message);
    }, 3000);
  }

  #stopDropAnnounce() {
    clearInterval(this.#timers.drop);
  }

  #announceText(text, assertive = false) {
    const announcer = assertive ? this.#announcerAssertive : this.#announcer;
    if (!announcer || !text) return;

    const timerKey = `announce_${assertive ? "assertive" : "polite"}`;
    clearTimeout(this.#timers[timerKey]);

    announcer.textContent = "";

    this.#timers[timerKey] = setTimeout(() => {
      announcer.textContent = text;
      this.#timers[timerKey] = setTimeout(() => {
        announcer.textContent = "";
      }, 1000);
    }, 100);
  }

  #resetDropZoneDragOverTimeout(dropZone) {
    clearTimeout(this.#timers.dropZoneDragOver);

    this.#timers.dropZoneDragOver = setTimeout(() => {
      this.#dragCounter = 0;
      dropZone.removeAttribute("data-dragover");
      this.#stopDropAnnounce();
    }, 400);
  }

  #resetWindowDragOverTimeout() {
    clearTimeout(this.#timers.windowDragOver);

    this.#timers.windowDragOver = setTimeout(() => {
      this.#resetWindowDropArea(true);
    }, 400);
  }

  #showViewportOverlay() {
    if (!this.#viewportOverlay?.hidden) return;

    this.#viewportOverlay?.removeAttribute("hidden");
    this.#startDropAnnounce();
  }

  #setViewportOverlayLabel() {
    const inputId = this.#fallbackInput.id;
    if (!inputId) return;

    const label = document.querySelector(`label[for="${CSS.escape(inputId)}"]`);
    const overlayLabel = this.#viewportOverlay?.querySelector(
      "[data-js-viewport-overlay-label]",
    );
    if (!label || !overlayLabel) return;

    const labelContent = label.cloneNode(true);
    labelContent
      .querySelector(".dads-form-control-label__requirement")
      ?.remove();
    overlayLabel.textContent = labelContent.textContent.trim();
    overlayLabel.removeAttribute("hidden");
  }

  #hideViewportOverlay() {
    this.#viewportOverlay?.setAttribute("hidden", "");
  }

  #resetWindowDropArea(announceUnavailable = false) {
    const wasVisible = this.#viewportOverlay && !this.#viewportOverlay.hidden;
    this.#hideViewportOverlay();
    this.#stopDropAnnounce();
    if (wasVisible && announceUnavailable) {
      this.#announceText(this.#getMessage("announce", "dropUnavailable"), true);
    }
  }

  #hasFiles(event) {
    return event.dataTransfer?.types.includes("Files");
  }

  #focusAfterFileRemoval(index) {
    const totalCount = this.files.length;

    if (totalCount === 0) {
      this.#selectButton.focus();
    } else if (index < this.files.length) {
      const nextFile = this.files[index];
      nextFile.element.querySelector("[data-js-remove-button]")?.focus();
    } else {
      const lastFile = this.files[this.files.length - 1];
      lastFile.element.querySelector("[data-js-remove-button]")?.focus();
    }
  }

  #getMessage(category, key, variables = {}) {
    const datasetKey = `${category}${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    let template = this.dataset[datasetKey];

    if (!template) {
      template = FileUpload.defaultMessages[category]?.[key] || "";
    }

    return template.replace(/\{(\w+)\}/g, (match, variable) => {
      return variables[variable] !== undefined ? variables[variable] : match;
    });
  }

  #loadExistingFiles() {
    const existingItems = this.#fileList.querySelectorAll(":scope > li");
    existingItems.forEach((item) => {
      const fileId = `file-${Math.random().toString(36).slice(-8)}`;
      item.dataset.id = fileId;

      const fileNameEl = item.querySelector('[data-slot="fileName"]');
      const fileSizeEl = item.querySelector('[data-slot="fileSizeBytes"]');
      const fileSizeText = fileSizeEl?.textContent.trim() ?? "0";

      const removeButton = item.querySelector("[data-js-remove-button]");

      if (fileNameEl && removeButton) {
        const nameId = `${fileId}-name`;
        const buttonId = `${fileId}-remove`;

        fileNameEl.id = nameId;
        removeButton.id = buttonId;
        removeButton.setAttribute("aria-labelledby", `${buttonId} ${nameId}`);
      }

      const fileInfo = {
        id: fileId,
        name: fileNameEl?.textContent.trim() ?? "",
        size: Number.parseInt(fileSizeText.replace(/,/g, ""), 10),
        isExisting: true,
        element: item,
      };
      this.files.push(fileInfo);
    });
  }

  #validateFiles() {
    this.errors = [];
    this.files.forEach((fileInfo) => {
      if (!fileInfo.isExisting) {
        fileInfo.errors = [];
      }
    });

    const newFiles = this.files.filter((f) => !f.isExisting);

    const maxFiles = Number.parseInt(this.getAttribute("max-files"), 10);
    if (!Number.isNaN(maxFiles) && this.files.length > maxFiles) {
      this.errors.push(
        this.#getMessage("error", "maxFiles", {
          max: maxFiles,
          current: this.files.length,
        }),
      );
    }

    const accept = this.#fallbackInput.accept;
    const allowedExtensions = parseAcceptAttribute(accept);
    const maxFileSize = parseSize(this.getAttribute("max-file-size"));
    const maxTotalSize = parseSize(this.getAttribute("max-total-size"));
    const totalSize = this.files.reduce((sum, fileInfo) => {
      return sum + (fileInfo.size || 0);
    }, 0);

    newFiles.forEach((fileInfo) => {
      if (allowedExtensions.length > 0) {
        const ext = getFileExtension(fileInfo.name);
        const mimeType = fileInfo.file.type;

        if (!isFileTypeAllowed(ext, mimeType, allowedExtensions)) {
          fileInfo.errors.push(this.#getMessage("error", "invalidType"));
        }
      }

      if (maxFileSize && fileInfo.size > maxFileSize) {
        const { size1: maxFormatted, size2: currentFormatted } =
          formatSizeWithDiff(maxFileSize, fileInfo.size);
        fileInfo.errors.push(
          this.#getMessage("error", "maxFileSize", {
            max: maxFormatted,
            current: currentFormatted,
          }),
        );
      }
    });

    if (maxTotalSize && totalSize > maxTotalSize) {
      const { size1: maxFormatted, size2: currentFormatted } =
        formatSizeWithDiff(maxTotalSize, totalSize);
      this.errors.push(
        this.#getMessage("error", "maxTotalSize", {
          max: maxFormatted,
          current: currentFormatted,
        }),
      );
    }

    const hasFileErrors = this.files.some((f) => f.errors?.length > 0);
    if (hasFileErrors) {
      this.errors.unshift(this.#getMessage("error", "hasFileErrors"));
    }
  }

  #updateUI() {
    this.#updateSelectedFilesMessage();
    this.#updateErrorMessages();
    this.#updateFileList();

    this.#fileList.toggleAttribute("hidden", this.files.length === 0);

    this.setAttribute("data-multiple", this.#isMultiple ? "true" : "false");

    if (this.errors.length > 0) {
      this.setAttribute("data-has-error", "true");
    } else {
      this.removeAttribute("data-has-error");
    }
  }

  #updateSelectedFilesMessage() {
    if (this.files.length === 0) {
      this.#selectSummary.textContent = "ファイルが選択されていません";
      return;
    }

    const currentFileCount = this.files.length;
    const currentTotalSize = this.files.reduce((sum, f) => sum + f.size, 0);
    const sizeFormatted = formatSize(currentTotalSize);
    const sizeBytes = currentTotalSize.toLocaleString();

    const message = this.#getMessage("label", "selectedFiles", {
      count: currentFileCount,
      sizeFormatted: sizeFormatted,
      sizeBytes: sizeBytes,
    });

    this.#selectSummary.textContent = message;
  }

  #updateErrorMessages() {
    this.#errorMessagesContainer.innerHTML = "";

    for (const errorText of this.errors) {
      const li = document.createElement("li");
      li.textContent = `＊${errorText}`;
      this.#errorMessagesContainer.appendChild(li);
    }
  }

  #updateFileList() {
    const newFiles = this.files.filter((f) => !f.element);

    newFiles.forEach((fileInfo) => {
      const li = this.#createFileItem(fileInfo);
      fileInfo.element = li;
      this.#fileList.appendChild(li);
    });
  }

  #createFileItem(fileInfo) {
    const hasErrors = fileInfo.errors && fileInfo.errors.length > 0;

    const clone = this.#fileItemTemplate.content.cloneNode(true);

    const slots = {
      fileName: fileInfo.name,
      fileSize: formatSize(fileInfo.size),
      fileSizeBytes: fileInfo.size.toLocaleString(),
    };

    Object.entries(slots).forEach(([key, value]) => {
      const elements = clone.querySelectorAll(`[data-slot="${key}"]`);
      elements.forEach((element) => {
        element.textContent = value;
      });
    });

    const li = clone.firstElementChild;
    li.dataset.id = fileInfo.id;

    const fileNameElement = li.querySelector('[data-slot="fileName"]');
    const removeButton = li.querySelector("[data-js-remove-button]");

    if (fileNameElement && removeButton) {
      const nameId = `${fileInfo.id}-name`;
      const removeId = `${fileInfo.id}-remove`;

      fileNameElement.id = nameId;
      removeButton.id = removeId;
      removeButton.setAttribute("aria-labelledby", `${removeId} ${nameId}`);
    }

    if (hasErrors) {
      li.setAttribute("data-error", "true");

      const infoDiv = li.querySelector("[data-js-file-info]");
      if (infoDiv) {
        fileInfo.errors.forEach((errorText) => {
          const errorP = document.createElement("p");
          errorP.textContent = `＊${errorText}`;
          infoDiv.appendChild(errorP);
        });
      }
    }

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.name = this.#fallbackInput.name;

    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(fileInfo.file);
    fileInput.files = dataTransfer.files;

    li.appendChild(fileInput);

    return li;
  }

  get #dropArea() {
    return this.querySelector("[data-js-drop-area]");
  }

  get #fallbackInput() {
    return this.querySelector("[data-js-input]");
  }

  get #selectButton() {
    return this.querySelector("[data-js-select-button]");
  }

  get #fileList() {
    return this.querySelector("[data-js-file-list]");
  }

  get #errorMessagesContainer() {
    return this.querySelector("[data-js-error-messages]");
  }

  get #fileItemTemplate() {
    return this.querySelector("[data-js-template]");
  }

  get #announcer() {
    return this.querySelector("[data-js-announcer]");
  }

  get #announcerAssertive() {
    return this.querySelector("[data-js-announcer-assertive]");
  }

  get #selectSummary() {
    return this.querySelector("[data-js-select-summary]");
  }

  get #isMultiple() {
    return this.#fallbackInput.hasAttribute("multiple");
  }

  get #dropAreaSize() {
    return this.getAttribute("data-drop-area-size") || "viewport";
  }

  get #isDropAreaInViewport() {
    const dropArea = this.#dropArea;
    if (!dropArea?.checkVisibility()) return false;

    const rect = dropArea.getBoundingClientRect();

    return (
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    );
  }
}

customElements.define("dads-file-upload", FileUpload);

/* Utility Functions */

function parseSize(sizeStr) {
  if (!sizeStr) return null;

  const units = {
    b: 1,
    kb: 1024,
    mb: 1024 * 1024,
    gb: 1024 * 1024 * 1024,
  };

  const match = sizeStr
    .toLowerCase()
    .match(/^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb)?$/);
  if (!match) return null;

  const value = parseFloat(match[1]);
  const unit = match[2] || "b";

  return value * units[unit];
}

function formatSize(bytes, precision = null) {
  if (bytes === 0) return "0B";

  const units = ["B", "KB", "MB", "GB"];
  const k = 1024;
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  const decimals = precision !== null ? precision : i > 0 ? 1 : 0;
  return `${parseFloat((bytes / k ** i).toFixed(decimals))}${units[i]}`;
}

function formatSizeWithDiff(bytes1, bytes2) {
  if (bytes1 === 0) return { size1: "0B", size2: formatSize(bytes2) };
  if (bytes2 === 0) return { size1: formatSize(bytes1), size2: "0B" };

  const units = ["B", "KB", "MB", "GB"];
  const k = 1024;
  const i1 = Math.floor(Math.log(bytes1) / Math.log(k));
  const i2 = Math.floor(Math.log(bytes2) / Math.log(k));

  const i = Math.max(i1, i2);
  const value1 = bytes1 / k ** i;
  const value2 = bytes2 / k ** i;

  if (i === 0 || value1 === value2) {
    const precision = i > 0 ? 1 : 0;
    return {
      size1: formatSize(bytes1, precision),
      size2: formatSize(bytes2, precision),
    };
  }

  let precision = 1;
  while (true) {
    const formatted1 = value1.toFixed(precision);
    const formatted2 = value2.toFixed(precision);
    if (formatted1 !== formatted2) {
      return {
        size1: `${parseFloat(formatted1)}${units[i]}`,
        size2: `${parseFloat(formatted2)}${units[i]}`,
      };
    }
    precision++;
  }
}

function parseAcceptAttribute(accept) {
  if (!accept) return [];
  return accept.split(",").map((s) => s.trim().toLowerCase());
}

function getFileExtension(filename) {
  const match = filename.match(/\.([^.]+)$/);
  return match ? `.${match[1].toLowerCase()}` : "";
}

function isFileTypeAllowed(ext, mimeType, allowedExtensions) {
  return allowedExtensions.some((allowed) => {
    if (allowed.includes("/*")) {
      const [category] = allowed.split("/");
      return mimeType.startsWith(`${category}/`);
    }
    if (allowed.startsWith(".")) {
      return ext === allowed;
    }
    return mimeType === allowed;
  });
}
return { FileUpload, parseSize, formatSize, formatSizeWithDiff, parseAcceptAttribute, getFileExtension, isFileTypeAllowed };
})();

(() => {
/*
 * ファイルアップロードの一覧とエラーを、増えたときも減ったときもなめらかに伸び縮みさせる。
 * file-upload.js と一緒に読み込むだけで動く。
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

const errorHeights = new WeakMap();

function readOptions(element) {
  const style = getComputedStyle(element);
  return {
    duration: readDuration(style, "--lav-duration-slow") * 0.7,
    easing: style.getPropertyValue("--lav-ease-out").trim(),
  };
}

function resize(element, heights, options) {
  const { paddingTop, paddingBottom } = getComputedStyle(element);
  const paddings = (padding) => heights.map((height) => (height ? padding : "0px"));
  return element.animate(
    {
      height: heights.map((height) => `${height}px`),
      paddingTop: paddings(paddingTop),
      paddingBottom: paddings(paddingBottom),
      overflow: ["clip", "clip"],
    },
    options,
  );
}

function enter(item, index) {
  const options = readOptions(item);
  const motion = Number.parseFloat(getComputedStyle(item).getPropertyValue("--lav-motion"));
  resize(item, [0, item.offsetHeight], options);
  for (const child of item.children) {
    child.animate(
      { opacity: [0, 1], translate: [`${-16 * motion}px 0`, "0 0"] },
      { ...options, delay: (60 + index * 60) * motion, fill: "backwards" },
    );
  }
}

/** 外した項目の写しを同じ場所に置き、縮め終えてから消す */
async function leave(list, item, next) {
  const ghost = item.cloneNode(true);
  for (const input of ghost.querySelectorAll("input")) input.remove();
  for (const element of [ghost, ...ghost.querySelectorAll("[id]")]) element.removeAttribute("id");
  ghost.removeAttribute("data-id");
  ghost.setAttribute("data-leaving", "");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  list.insertBefore(ghost, next?.parentNode === list ? next : null);

  const options = { ...readOptions(ghost), fill: "forwards" };
  const shrink = resize(ghost, [ghost.offsetHeight, 0], options);
  ghost.animate({ opacity: [1, 0] }, { ...options, duration: options.duration * 0.6 });
  await shrink.finished;
  ghost.remove();
}

const isItem = (node) =>
  node.matches?.(".dads-file-upload__file-item") && !node.hasAttribute("data-leaving");

const observer = new MutationObserver((records) => {
  const added = [];
  const errors = new Set();

  for (const { target, addedNodes, removedNodes, nextSibling } of records) {
    if (target.matches?.(".dads-file-upload__error-messages")) errors.add(target);
    if (!target.matches?.(".dads-file-upload__file-list")) continue;
    for (const node of removedNodes) if (isItem(node)) leave(target, node, nextSibling);
    added.push(...[...addedNodes].filter((node) => isItem(node) && node.isConnected));
  }

  added.forEach(enter);

  for (const list of errors) {
    const from = errorHeights.get(list) ?? 0;
    for (const animation of list.getAnimations()) animation.cancel();
    const to = list.offsetHeight;
    errorHeights.set(list, to);
    if (from !== to) resize(list, [from, to], readOptions(list));
  }
});

observer.observe(document, { subtree: true, childList: true });
})();

const { LanguageSelector } = (() => {
class LanguageSelector extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupEventListeners() {
    const { signal } = this.#abort;
    this.#opener.addEventListener("click", (e) => this.#handleOpenerClick(e), {
      signal,
    });
    this.#opener.addEventListener(
      "keydown",
      (e) => this.#handleOpenerKeydown(e),
      { signal },
    );
    this.#menu.addEventListener("keydown", (e) => this.#handleMenuKeydown(e), {
      signal,
    });
    this.#menu.addEventListener(
      "focusout",
      (e) => this.#handleMenuFocusOut(e),
      { signal },
    );
    document.addEventListener("click", (e) => this.#handleClickOutside(e), {
      signal,
    });
    document.addEventListener("keydown", (e) => this.#handleEscape(e), {
      signal,
    });
    this.addEventListener(
      "click",
      (event) => {
        if (event.target.closest("[data-js-menu-item]"))
          this.#handleMenuItemClick();
      },
      { signal },
    );
  }

  #handleOpenerClick(event) {
    event.preventDefault();
    this.#toggleMenu();
  }

  #handleOpenerKeydown(event) {
    if (!this.#isOpen) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        this.#focusFirstMenuItem();
        break;
      case "ArrowUp":
        event.preventDefault();
        this.#focusLastMenuItem();
        break;
    }
  }

  #handleMenuKeydown(event) {
    if (!this.#isOpen) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        this.#focusNextMenuItem();
        break;
      case "ArrowUp":
        event.preventDefault();
        this.#focusPreviousMenuItem();
        break;
      case "Home":
        event.preventDefault();
        this.#focusFirstMenuItem();
        break;
      case "End":
        event.preventDefault();
        this.#focusLastMenuItem();
        break;
    }
  }

  #handleMenuItemClick() {
    this.#closeMenu();
    this.#opener.focus();
  }

  #handleClickOutside(event) {
    if (!this.#isOpen) return;
    if (!this.contains(event.target)) {
      this.#closeMenu();
    }
  }

  #handleMenuFocusOut(event) {
    if (!this.#isOpen) return;
    if (!event.relatedTarget) return;

    if (!this.contains(event.relatedTarget)) {
      this.#closeMenu();
    }
  }

  #handleEscape(event) {
    if (event.key === "Escape" && this.#isOpen) {
      event.preventDefault();
      this.#closeMenu();
      this.#opener.focus();
    }
  }

  #toggleMenu() {
    if (this.#isOpen) {
      this.#closeMenu();
    } else {
      this.#openMenu();
    }
  }

  #openMenu() {
    this.#popup.hidden = false;
    this.#opener.setAttribute("aria-expanded", "true");
  }

  #closeMenu() {
    this.#popup.hidden = true;
    this.#opener.setAttribute("aria-expanded", "false");
  }

  #focusFirstMenuItem() {
    this.#focusItem(0);
  }

  #focusLastMenuItem() {
    this.#focusItem(this.#menuItems.length - 1);
  }

  #focusNextMenuItem() {
    if (this.#currentIndex >= this.#menuItems.length - 1) {
      this.#focusItem(0);
    } else {
      this.#focusItem(this.#currentIndex + 1);
    }
  }

  #focusPreviousMenuItem() {
    if (this.#currentIndex <= 0) {
      this.#focusItem(this.#menuItems.length - 1);
    } else {
      this.#focusItem(this.#currentIndex - 1);
    }
  }

  #focusItem(index) {
    this.#menuItems[index]?.focus();
  }

  get #opener() {
    return this.querySelector("[data-js-opener]");
  }

  get #popup() {
    return this.querySelector("[data-js-popup]");
  }

  get #menu() {
    return this.querySelector("[data-js-menu]");
  }

  get #menuItems() {
    return Array.from(this.querySelectorAll("[data-js-menu-item]"));
  }

  get #isOpen() {
    return this.#opener.getAttribute("aria-expanded") === "true";
  }

  get #currentIndex() {
    return this.#menuItems.findIndex((item) => item === document.activeElement);
  }
}

customElements.define("dads-language-selector", LanguageSelector);
return { LanguageSelector };
})();

const { MegaMenu } = (() => {
class MegaMenu extends HTMLElement {
  #abort = null;
  #positionAbort = null;

  #frame = null;

  connectedCallback() {
    this.#abort = new AbortController();
    const { signal } = this.#abort;
    this.addEventListener("toggle", () => this.#update(), { signal });
    this.#update();
  }

  disconnectedCallback() {
    this.#abort.abort();
    this.#stopPositionTracking();
  }

  #update() {
    const open = this.matches(":popover-open");
    const button = this.#button;

    button?.setAttribute("aria-expanded", String(open));
    this.#stopPositionTracking();
    if (!open) {
      this.removeAttribute("data-positioned");
      return;
    }

    this.#positionAbort = new AbortController();
    window.addEventListener("resize", () => this.#schedulePosition(), {
      signal: this.#positionAbort.signal,
    });
    // lavで変更: ページと一緒に流れるメニューでは、スクロールのたびに置き直さない
    if (this.#isPinned) {
      document.addEventListener("scroll", () => this.#schedulePosition(), {
        capture: true,
        signal: this.#positionAbort.signal,
      });
    }

    this.#position();
  }

  #stopPositionTracking() {
    this.#positionAbort?.abort();
    this.#positionAbort = null;

    cancelAnimationFrame(this.#frame);
    this.#frame = null;
  }

  #schedulePosition() {
    if (!this.matches(":popover-open") || this.#frame !== null) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = null;
      if (this.isConnected && this.matches(":popover-open")) this.#position();
    });
  }

  #position() {
    const navigation = this.#navigation;
    const firstItem = navigation?.firstElementChild;
    if (!firstItem) return;

    const rect = navigation.getBoundingClientRect();
    const root = document.documentElement;
    const viewportWidth = root.getBoundingClientRect().width;
    const margin = Number.parseFloat(getComputedStyle(root).fontSize);
    const width = Math.min(rect.width, Math.max(0, viewportWidth - margin * 2));
    const left = Math.max(
      margin,
      Math.min(
        firstItem.getBoundingClientRect().left,
        viewportWidth - width - margin,
      ),
    );

    // lavで変更: 元は画面に固定した面をスクロールのたびに置き直すため、メニューから
    // 遅れて動き、高さも変わる。画面に留まるメニューのほかは、面をページに置く
    const isPinned = this.#isPinned;
    const top = isPinned ? rect.bottom : rect.bottom + window.scrollY;
    this.style.position = isPinned ? "fixed" : "absolute";

    this.style.setProperty("--_mega-menu-viewport-width", `${viewportWidth}px`);
    this.style.setProperty("--_mega-menu-top", `${top}px`);
    this.style.setProperty("--_mega-menu-left", `${left}px`);
    this.style.setProperty("--_mega-menu-width", `${width}px`);
    this.setAttribute("data-positioned", "");
  }

  // lavで追加: 画面に留まる（fixed か sticky の）要素の中にあるか
  get #isPinned() {
    for (let element = this.#navigation; element; element = element.parentElement) {
      const { position } = getComputedStyle(element);
      if (position === "fixed" || position === "sticky") return true;
    }
    return false;
  }

  get #button() {
    return document.querySelector(
      `button[popovertarget="${CSS.escape(this.id)}"]:not([popovertargetaction="hide"])`,
    );
  }

  get #navigation() {
    return this.closest("[data-js-mega-menu-navigation]");
  }
}

customElements.define("dads-mega-menu", MegaMenu);
return { MegaMenu };
})();

(() => {
/*
 * メガメニューを、薄くなりながら閉じる。mega-menu.js と一緒に読み込むだけで動く。
 * Safariは閉じた面をすぐ消すので、同じ場所に写しを出して薄くする。
 * ほかのブラウザでは mega-menu.css が動かすので、何もしない。
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

function leave(menu) {
  const { scrollTop } = menu;
  const copy = document.createElement("div");
  copy.className = menu.className;
  copy.style.cssText = menu.style.cssText;
  copy.popover = "manual";
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.setAttribute("data-positioned", "");
  copy.setAttribute("data-closing", "");
  copy.append(...[...menu.childNodes].map((node) => node.cloneNode(true)));
  for (const element of copy.querySelectorAll("[id]")) element.removeAttribute("id");
  menu.after(copy);

  const fade = () => {
    copy.showPopover();
    copy.scrollTop = scrollTop;
    const style = getComputedStyle(copy);
    const motion = Number.parseFloat(style.getPropertyValue("--lav-motion"));
    copy.animate(
      { opacity: [1, 0], translate: ["0 0", `0 ${-14 * motion}px`] },
      {
        duration: readDuration(style, "--lav-duration-base"),
        easing: style.getPropertyValue("--lav-ease-in-out").trim(),
        fill: "forwards",
      },
    ).onfinish = () => copy.remove();
  };

  try {
    fade();
  } catch {
    // 閉じる途中に別の面を出せないブラウザでは、閉じ終わってから出す
    menu.addEventListener("toggle", () => copy.isConnected && fade(), { once: true });
  }
}

if (!CSS.supports("overlay", "auto")) {
  document.addEventListener(
    "beforetoggle",
    ({ target, newState }) => {
      if (newState === "closed" && target.matches("dads-mega-menu[data-positioned]")) leave(target);
    },
    true,
  );
}
})();

const { toggleMenuList } = (() => {
/*
 * メニューリストの子メニューを開閉する。
 * aria-expanded を付けた項目を押すと、すぐ後ろの子メニュー（ul）の高さをなめらかに変え、
 * data-expanded と aria-expanded、子メニューの hidden を切り替える
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

const running = new WeakMap();

function toggleMenuList(item, expand = item.getAttribute("aria-expanded") !== "true") {
  const list = item.nextElementSibling;
  item.setAttribute("aria-expanded", String(expand));
  item.toggleAttribute("data-expanded", expand);

  // 動いている途中なら、その高さと濃さから続ける
  const style = getComputedStyle(list);
  const from = list.hidden ? { height: "0px", opacity: 0 } : { height: style.height, opacity: style.opacity };
  running.get(list)?.cancel();
  list.hidden = false;
  const to = expand ? { height: style.height, opacity: 1 } : { height: "0px", opacity: 0 };

  const animation = list.animate(
    [
      { ...from, overflow: "clip" },
      { ...to, overflow: "clip" },
    ],
    {
      duration: readDuration(style, "--lav-duration-slow") * 0.7,
      easing: style.getPropertyValue(expand ? "--lav-ease-out" : "--lav-ease-in-out").trim(),
    },
  );
  running.set(list, animation);
  animation.onfinish = () => {
    list.hidden = !expand;
  };
}

document.addEventListener("click", (event) => {
  const item = event.target.closest(".dads-menu-list__item[aria-expanded]");
  if (item?.nextElementSibling?.matches(".dads-menu-list__list")) toggleMenuList(item);
});
return { toggleMenuList };
})();

const { MenuListBox } = (() => {
class MenuListBox extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupEventListeners() {
    const { signal } = this.#abort;
    this.#opener.addEventListener("click", (e) => this.#handleOpenerClick(e), {
      signal,
    });
    this.#opener.addEventListener(
      "keydown",
      (e) => this.#handleOpenerKeydown(e),
      { signal },
    );
    this.#menu.addEventListener("keydown", (e) => this.#handleMenuKeydown(e), {
      signal,
    });
    this.#menu.addEventListener(
      "focusout",
      (e) => this.#handleMenuFocusOut(e),
      { signal },
    );
    document.addEventListener("click", (e) => this.#handleClickOutside(e), {
      signal,
    });
    document.addEventListener("keydown", (e) => this.#handleEscape(e), {
      signal,
    });
    this.addEventListener(
      "click",
      (event) => {
        const item = event.target.closest("[data-js-menu-item]");
        if (item) this.#selectMenuItem(item);
      },
      { signal },
    );
  }

  #handleOpenerClick(event) {
    event.preventDefault();
    this.#toggleMenu();
    if (this.#isOpen) {
      this.#focusFirstMenuItem();
    }
  }

  #handleOpenerKeydown(event) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        this.#openMenu();
        this.#focusFirstMenuItem();
        break;
      case "ArrowUp":
        event.preventDefault();
        this.#openMenu();
        this.#focusLastMenuItem();
        break;
    }
  }

  #handleMenuKeydown(event) {
    if (!this.#isOpen) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        this.#focusNextMenuItem();
        break;
      case "ArrowUp":
        event.preventDefault();
        this.#focusPreviousMenuItem();
        break;
      case "Home":
        event.preventDefault();
        this.#focusFirstMenuItem();
        break;
      case "End":
        event.preventDefault();
        this.#focusLastMenuItem();
        break;
    }
  }

  #handleClickOutside(event) {
    if (!this.#isOpen) return;
    if (!this.contains(event.target)) {
      this.#closeMenu();
    }
  }

  #handleMenuFocusOut(event) {
    if (!this.#isOpen) return;
    if (!event.relatedTarget) return;

    if (!this.contains(event.relatedTarget)) {
      this.#closeMenu();
    }
  }

  #handleEscape(event) {
    if (event.key === "Escape" && this.#isOpen) {
      event.preventDefault();
      this.#closeMenu();
      this.#opener.focus();
    }
  }

  #toggleMenu() {
    if (this.#isOpen) {
      this.#closeMenu();
    } else {
      this.#openMenu();
    }
  }

  #openMenu() {
    this.#popup.hidden = false;
    this.#opener.setAttribute("aria-expanded", "true");
  }

  #closeMenu() {
    this.#popup.hidden = true;
    this.#opener.setAttribute("aria-expanded", "false");
  }

  #focusFirstMenuItem() {
    this.#focusItem(0);
  }

  #focusLastMenuItem() {
    this.#focusItem(this.#menuItems.length - 1);
  }

  #focusNextMenuItem() {
    if (this.#currentIndex >= this.#menuItems.length - 1) {
      this.#focusItem(0);
    } else {
      this.#focusItem(this.#currentIndex + 1);
    }
  }

  #focusPreviousMenuItem() {
    if (this.#currentIndex <= 0) {
      this.#focusItem(this.#menuItems.length - 1);
    } else {
      this.#focusItem(this.#currentIndex - 1);
    }
  }

  #focusItem(index) {
    const menuItems = this.#menuItems;

    if (index >= 0 && index < menuItems.length) {
      menuItems.forEach((item) => {
        item.setAttribute("tabindex", "-1");
      });
      menuItems[index].setAttribute("tabindex", "0");
      menuItems[index].focus();
    }
  }

  #selectMenuItem(menuItem) {
    const selectedText = menuItem.textContent.trim();

    this.dispatchEvent(
      new CustomEvent("menuitemselect", {
        bubbles: true,
        detail: {
          selectedItem: menuItem,
          selectedValue: selectedText,
          selectedIndex: this.#menuItems.indexOf(menuItem),
        },
      }),
    );

    this.#closeMenu();
    this.#opener.focus();
  }

  get #opener() {
    return this.querySelector("[data-js-opener]");
  }

  get #popup() {
    return this.querySelector("[data-js-popup]");
  }

  get #menu() {
    return this.querySelector("[data-js-menu]");
  }

  get #menuItems() {
    return Array.from(this.querySelectorAll("[data-js-menu-item]"));
  }

  get #isOpen() {
    return this.#opener.getAttribute("aria-expanded") === "true";
  }

  get #currentIndex() {
    return this.#menuItems.findIndex((item) => item === document.activeElement);
  }
}

customElements.define("dads-menu-list-box", MenuListBox);
return { MenuListBox };
})();

(() => {
/*
 * メニューリストボックスとランゲージセレクターの面を、薄くなりながら閉じる。
 * 面が画面の右にはみ出すときは、左へずらす。
 * menu-list-box.js か language-selector.js と一緒に読み込むだけで動く。
 */

function placeInView(popup) {
  popup.style.marginLeft = "";
  // 開く動きで縮んでいる間も正しく測れるように、置き場所と幅から求める
  const left = popup.offsetParent.getBoundingClientRect().left + popup.offsetLeft;
  const overflow = left + popup.offsetWidth + 8 - document.documentElement.offsetWidth;
  const shift = Math.min(Math.max(0, overflow), Math.max(0, left - 8));
  popup.style.marginLeft = shift ? `${-shift}px` : "";
  popup.style.setProperty("--_origin", `calc(1.5rem + ${shift}px)`);
}

async function leave(popup) {
  popup.setAttribute("data-closing", "");
  const animations = popup.getAnimations();
  await Promise.allSettled(animations.map((animation) => animation.finished));
  // 閉じる途中で開き直したときは、開いたままにする
  if (popup.hidden) popup.removeAttribute("data-closing");
}

new MutationObserver((records) => {
  const popups = new Set(records.map(({ target }) => target));
  for (const popup of popups) {
    if (!popup.matches(".dads-menu-list-box__popup")) continue;
    if (popup.hidden) {
      leave(popup);
    } else {
      popup.removeAttribute("data-closing");
      placeInView(popup);
    }
  }
}).observe(document, { subtree: true, attributeFilter: ["hidden"] });
})();

const { closeNotificationBanner } = (() => {
/*
 * お知らせ枠の「閉じる」。高さを0まで縮めてから hidden を付ける
 * 読み込むだけで、ページ内のすべての「閉じる」ボタンで動く
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

const closing = new WeakSet();

/** 並びの中で、枠と一緒に消える隙間を先に詰めるための相手と量 */
function findGap(banner) {
  const style = getComputedStyle(banner.parentElement);
  const isColumn =
    (style.display.endsWith("flex") && style.flexDirection === "column") ||
    (style.display.endsWith("grid") && !style.gridTemplateColumns.includes(" "));
  const size = isColumn ? Number.parseFloat(style.rowGap) || 0 : 0;
  const siblings = [...banner.parentElement.children];
  const index = siblings.indexOf(banner);
  const isShown = (element) => element.getClientRects().length > 0;
  const next = siblings.slice(index + 1).find(isShown);
  const previous = siblings.slice(0, index).findLast(isShown);
  return { size, target: next ?? previous, side: next ? "marginTop" : "marginBottom" };
}

async function closeNotificationBanner(banner) {
  if (closing.has(banner) || banner.hidden) return;
  closing.add(banner);

  const style = getComputedStyle(banner);
  const options = {
    duration: readDuration(style, "--lav-duration-slow") * 0.7,
    easing: style.getPropertyValue("--lav-ease-out").trim(),
    fill: "forwards",
  };
  const animations = [
    banner.animate(
      {
        height: [`${banner.offsetHeight}px`, "0px"],
        // 枠線は1pxより細くならず最後に飛ぶので、始めから余白に含めて縮める
        borderBlockWidth: ["0px", "0px"],
        paddingTop: [`calc(${style.paddingTop} + ${style.borderTopWidth})`, "0px"],
        paddingBottom: [`calc(${style.paddingBottom} + ${style.borderBottomWidth})`, "0px"],
        marginBlock: [style.marginBlock, "0px"],
        overflow: ["clip", "clip"],
      },
      options,
    ),
    banner.animate({ opacity: [1, 0] }, { ...options, duration: options.duration * 0.6 }),
  ];

  const gap = findGap(banner);
  if (gap.size && gap.target) {
    const margin = Number.parseFloat(getComputedStyle(gap.target)[gap.side]) || 0;
    animations.push(
      gap.target.animate({ [gap.side]: [`${margin}px`, `${margin - gap.size}px`] }, options),
    );
  }

  await Promise.all(animations.map((animation) => animation.finished));

  // hidden のフェードは済んでいるので、二重に動かさない
  banner.style.transition = "none";
  banner.hidden = true;
  for (const animation of animations) animation.cancel();
  banner.getBoundingClientRect();
  banner.style.transition = "";
  closing.delete(banner);
}

document.addEventListener("click", (event) => {
  const button = event.target.closest(".dads-notification-banner__close");
  const banner = button?.closest(".dads-notification-banner");
  if (banner) closeNotificationBanner(banner);
});
return { closeNotificationBanner };
})();

(() => {
/*
 * ページナビゲーションの数字が変わったとき、進んだ向きから数字を滑り込ませる。
 * 読み込むだけで動く。数字の書き換えそのものは、使う側で行う。
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

const readPage = (text) => Number.parseInt(text.replaceAll(",", ""), 10);

const observer = new MutationObserver((records) => {
  const before = new Map();
  for (const { target, removedNodes, oldValue } of records) {
    const counter = (target.closest ? target : target.parentElement)?.closest(
      ".dads-page-navigation__counter",
    );
    if (!counter || before.has(counter)) continue;
    before.set(counter, readPage(oldValue ?? removedNodes[0]?.textContent ?? ""));
  }

  for (const [counter, from] of before) {
    const direction = Math.sign(readPage(counter.textContent) - from);
    if (!direction) continue;
    const style = getComputedStyle(counter);
    const distance = 14 * direction * Number.parseFloat(style.getPropertyValue("--lav-motion"));
    counter.animate(
      { opacity: [0, 1], translate: [`${distance}px 0`, "0 0"] },
      {
        duration: readDuration(style, "--lav-duration-slow") * 0.7,
        easing: style.getPropertyValue("--lav-ease-spring").trim(),
      },
    );
  }
});

observer.observe(document, {
  subtree: true,
  childList: true,
  characterData: true,
  characterDataOldValue: true,
});
})();

(() => {
class ProgressIndicator extends HTMLElement {
  static DEFAULT_ANNOUNCE_INTERVAL_MS = 5000;

  static get observedAttributes() {
    return ["value", "active"];
  }

  static get defaultMessages() {
    return {
      announce: {
        start: "読み込みを開始しました",
        end: "読み込みが完了しました",
        long: "読み込み中です",
        longWithValue: "{value}% 読み込みました。",
      },
      label: {
        defaultLabel: "読み込み中",
      },
    };
  }

  #announcerEl = null;
  #longTimer = 0;
  #repeatTimer = 0;
  #announceTimer = 0;

  connectedCallback() {
    this.#validateIntent();
    this.#setupAnnouncer();
    this.#setup();
    this.#updateValue();

    if (this.active) {
      this.#handleStart();
    }
  }

  disconnectedCallback() {
    this.#clearTimers();
    this.#announcerEl?.remove();
    this.#announcerEl = null;
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;

    if (name === "value") {
      this.#updateValue();
    }

    if (name === "active") {
      if (newValue !== null) {
        this.#handleStart();
      } else {
        this.#handleStop();
      }
    }
  }

  // --- Public properties ---

  get value() {
    const value = this.getAttribute("value");
    if (value === null || value === "") {
      return null;
    }
    const numValue = Number(value);
    return Number.isNaN(numValue) ? null : Math.min(100, Math.max(0, numValue));
  }

  set value(val) {
    if (val === null || val === undefined) {
      this.removeAttribute("value");
      return;
    }
    const numValue = Math.min(100, Math.max(0, Number(val) || 0));
    this.setAttribute("value", String(numValue));
  }

  get active() {
    return this.hasAttribute("active");
  }

  set active(val) {
    if (val) {
      this.setAttribute("active", "");
    } else {
      this.removeAttribute("active");
    }
  }

  start() {
    this.setAttribute("active", "");
  }

  stop() {
    this.removeAttribute("active");
  }

  get intent() {
    const val = this.getAttribute("intent");
    if (val === "explicit" || val === "passive") return val;
    return null;
  }

  get announceInterval() {
    const val = this.getAttribute("announce-interval");
    if (val === null || val === "") {
      return ProgressIndicator.DEFAULT_ANNOUNCE_INTERVAL_MS;
    }
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) {
      return ProgressIndicator.DEFAULT_ANNOUNCE_INTERVAL_MS;
    }
    return num * 1000;
  }

  // --- Private methods ---

  #validateIntent() {
    const val = this.getAttribute("intent");
    if (val !== "explicit" && val !== "passive") {
      throw new Error(
        `[dads-progress-indicator] "intent" 属性は必須です。"explicit" または "passive" を指定してください。`,
      );
    }
  }

  #setupAnnouncer() {
    if (this.#announcerEl) return;

    const el = document.createElement("span");
    el.setAttribute("role", "status");

    // Visually hidden
    el.style.cssText =
      "clip:rect(0 0 0 0);clip-path:inset(50%);height:1px;overflow:hidden;position:absolute;white-space:nowrap;width:1px;";

    this.after(el);
    this.#announcerEl = el;
  }

  #setup() {
    this.setAttribute("role", "progressbar");
    this.setAttribute("aria-valuemin", "0");
    this.setAttribute("aria-valuemax", "100");

    const label = this.label;
    if (label && label.textContent.trim() !== "") {
      const labelId = `dads-pi-${crypto.randomUUID()}`;
      label.id = labelId;
      this.setAttribute("aria-labelledby", labelId);
    } else {
      label?.remove();
      this.setAttribute(
        "aria-label",
        this.#getMessage("label", "defaultLabel"),
      );
    }
  }

  #updateValue() {
    const value = this.value;

    if (value !== null) {
      this.indicator?.removeAttribute("data-indeterminate");
      this.setAttribute("aria-valuenow", String(value));
      this.style.setProperty("--value", String(value));

      if (this.percentage) {
        const intValue = Math.round(value);
        this.percentage.innerHTML = ` (<span>${intValue}</span>%)`;
      }
    } else {
      this.indicator?.setAttribute("data-indeterminate", "");
      this.removeAttribute("aria-valuenow");
      this.style.removeProperty("--value");

      if (this.percentage) {
        this.percentage.textContent = "";
      }
    }
  }

  #shouldAnnounce() {
    return this.intent === "explicit";
  }

  #getMessage(category, key, variables = {}) {
    const datasetKey = `${category}${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    let template = this.dataset[datasetKey];

    if (!template) {
      template = ProgressIndicator.defaultMessages[category]?.[key] || "";
    }

    return template.replace(/\{(\w+)\}/g, (match, variable) => {
      return variables[variable] !== undefined ? variables[variable] : match;
    });
  }

  #handleStart() {
    if (this.#shouldAnnounce()) {
      this.#announce(this.#getMessage("announce", "start"));
      this.#scheduleLongAndRepeats();
    }
  }

  #handleStop() {
    this.#clearTimers();

    if (this.#shouldAnnounce()) {
      this.#announce(this.#getMessage("announce", "end"));
    }
  }

  #announce(text) {
    if (!this.#announcerEl) return;

    this.#announceTimer = setTimeout(() => {
      this.#announcerEl.textContent = text;
      this.#announceTimer = setTimeout(() => {
        this.#announcerEl.textContent = "";
      }, 1000);
    }, 100);
  }

  #announceLong() {
    const value = this.value;
    if (value !== null) {
      this.#announce(
        this.#getMessage("announce", "longWithValue", {
          value: Math.round(value),
        }),
      );
    } else {
      this.#announce(this.#getMessage("announce", "long"));
    }
  }

  #scheduleLongAndRepeats() {
    if (!this.#shouldAnnounce()) return;
    this.#clearLongTimers();

    const interval = this.announceInterval;

    this.#longTimer = setTimeout(() => {
      if (!this.active || !this.#shouldAnnounce()) return;

      this.#announceLong();

      this.#repeatTimer = setInterval(() => {
        if (!this.active || !this.#shouldAnnounce()) return;
        this.#announceLong();
      }, interval);
    }, interval);
  }

  #clearLongTimers() {
    clearTimeout(this.#longTimer);
    clearInterval(this.#repeatTimer);
  }

  #clearTimers() {
    this.#clearLongTimers();
    clearTimeout(this.#announceTimer);
  }

  // --- DOM references ---

  get label() {
    return this.querySelector("[data-js-label]");
  }

  get indicator() {
    return this.querySelector("[data-js-indicator]");
  }

  get percentage() {
    return this.querySelector("[data-js-percentage]");
  }
}

customElements.define("dads-progress-indicator", ProgressIndicator);
})();

const { ScrollShadow } = (() => {
class ScrollShadow extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setup();
    this.#setupEventListeners();
    this.#update();
  }

  disconnectedCallback() {
    this.#abort.abort();
    this.#teardown();
  }

  #setup() {
    Object.assign(this.style, {
      position: "relative",
      marginRight: "calc(var(--scroll-shadow-padding) * -1)",
      marginLeft: "calc(var(--scroll-shadow-padding) * -1)",
      display: "flex",
      overflowX: "auto",
      paddingRight: "var(--scroll-shadow-padding)",
      paddingBottom: "calc(8 / 16 * 1rem)",
      paddingLeft: "var(--scroll-shadow-padding)",
    });

    this.tabIndex = 0;

    const commonShadowStyles = `
      position: sticky;
      top: 0;
      bottom: 0;
      flex-shrink: 0;
      width: calc(24 / 16 * 1rem);
      transition: opacity 0.3s ease;
      opacity: 0;
      pointer-events: none;`;

    this.insertAdjacentHTML(
      "afterbegin",
      `<div class="dads-scroll-shadow__left" style="
        ${commonShadowStyles}
        left: calc(var(--scroll-shadow-padding) * -1);
        margin-right: calc(-24 / 16 * 1rem);
        background: linear-gradient(to right, rgba(0, 0, 0, 0.4), transparent);
      "></div>`,
    );

    this.insertAdjacentHTML(
      "beforeend",
      `<div class="dads-scroll-shadow__right" style="
        ${commonShadowStyles}
        right: calc(var(--scroll-shadow-padding) * -1);
        margin-left: calc(-24 / 16 * 1rem);
        background: linear-gradient(to left, rgba(0, 0, 0, 0.4), transparent);
      "></div>`,
    );
  }

  #teardown() {
    this.removeAttribute("tabindex");
    this.querySelector(".dads-scroll-shadow__left")?.remove();
    this.querySelector(".dads-scroll-shadow__right")?.remove();
  }

  #setupEventListeners() {
    const { signal } = this.#abort;
    this.addEventListener("scroll", () => this.#update(), { signal });
    window.addEventListener("resize", () => this.#update(), { signal });
  }

  #update() {
    if (this.#leftShadow) {
      this.#leftShadow.style.opacity = this.#hasLeftShadow ? "1" : "0";
    }
    if (this.#rightShadow) {
      this.#rightShadow.style.opacity = this.#hasRightShadow ? "1" : "0";
    }
  }

  get #leftShadow() {
    return this.querySelector(".dads-scroll-shadow__left");
  }

  get #rightShadow() {
    return this.querySelector(".dads-scroll-shadow__right");
  }

  get #hasLeftShadow() {
    const paddingValue = this.#getPaddingValue();
    return this.scrollLeft > paddingValue;
  }

  get #hasRightShadow() {
    const paddingValue = this.#getPaddingValue();
    return this.scrollLeft + this.clientWidth < this.scrollWidth - paddingValue;
  }

  #getPaddingValue() {
    return resolveVarPx(this, "--scroll-shadow-padding");
  }
}

function resolveVarPx(targetEl, varName) {
  const probe = document.createElement("div");
  probe.style.cssText = `
    position:absolute;
    visibility:hidden;
    width:var(${varName});
  `;
  targetEl.appendChild(probe);
  const px = parseFloat(getComputedStyle(probe).width);
  probe.remove();
  return px;
}

customElements.define("dads-scroll-shadow", ScrollShadow);
return { ScrollShadow };
})();

const { SwitchMode } = (() => {
class SwitchMode extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupEventListeners() {
    const signal = this.#abort.signal;

    this.addEventListener(
      "click",
      (e) => {
        const button = e.target.closest("[data-js-option]");
        if (!button || !this.contains(button)) return;
        this.#select(button);
      },
      { signal },
    );
  }

  #select(button) {
    if (this.#isDisabled(button)) return;

    const checked = button.getAttribute("aria-checked") !== "true";

    for (const option of this.#options) {
      option.setAttribute(
        "aria-checked",
        option === button ? String(checked) : String(!checked),
      );
    }

    button.dispatchEvent(new Event("input", { bubbles: true }));
    button.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #isDisabled(button) {
    return button.disabled || button.getAttribute("aria-disabled") === "true";
  }

  get #options() {
    return this.querySelectorAll("[data-js-option]");
  }
}

customElements.define("dads-switch-mode", SwitchMode);
return { SwitchMode };
})();

const { SwitchOnOff } = (() => {
class SwitchOnOff extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupEventListeners() {
    const signal = this.#abort.signal;

    this.addEventListener(
      "click",
      (e) => {
        const button = e.target.closest("[data-js-toggle]");
        if (!button || !this.contains(button)) return;
        this.#toggle(button);
      },
      { signal },
    );
  }

  #toggle(button) {
    if (this.#isDisabled(button)) return;

    const checked = button.getAttribute("aria-checked") !== "true";
    button.setAttribute("aria-checked", String(checked));

    button.dispatchEvent(new Event("input", { bubbles: true }));
    button.dispatchEvent(new Event("change", { bubbles: true }));
  }

  #isDisabled(button) {
    return button.disabled || button.getAttribute("aria-disabled") === "true";
  }
}

customElements.define("dads-switch-on-off", SwitchOnOff);
return { SwitchOnOff };
})();

const { Tab } = (() => {
class Tab extends HTMLElement {
  #abort = null;
  #insertedHeadings = [];

  connectedCallback() {
    this.#abort = new AbortController();

    const labelledby = this.#list?.getAttribute("aria-labelledby");
    if (!labelledby) {
      throw new Error(
        "[dads-tab] [data-js-tab-list] に aria-labelledby 属性が必要です。タブ全体の見出し要素のIDを指定してください。",
      );
    }

    const headingEl = document.getElementById(labelledby);
    if (!headingEl) {
      throw new Error(
        `[dads-tab] aria-labelledby="${labelledby}" に対応する要素が見つかりません。`,
      );
    }

    this.#insertPanelHeadings(headingEl);
    this.#selectTab(this.#findActiveIndex());
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
    for (const heading of this.#insertedHeadings) {
      heading.remove();
    }
    this.#insertedHeadings = [];
  }

  #insertPanelHeadings(headingEl) {
    const match = headingEl.tagName.match(/^H([1-6])$/i);
    const headingLevel = match ? Number.parseInt(match[1], 10) : 2;
    const level = Math.min(headingLevel + 1, 6);

    const tabs = this.#tabs;
    const panels = this.#panels;

    panels.forEach((panel, index) => {
      const tab = tabs[index];
      if (!tab) return;

      const label = tab.textContent.trim();
      const heading = document.createElement(`h${level}`);
      heading.textContent = label;
      heading.setAttribute("tabindex", "-1");

      Object.assign(heading.style, {
        clip: "rect(0 0 0 0)",
        clipPath: "inset(50%)",
        height: "1px",
        overflow: "hidden",
        position: "absolute",
        whiteSpace: "nowrap",
        width: "1px",
      });

      panel.insertBefore(heading, panel.firstChild);
      this.#insertedHeadings.push(heading);
    });
  }

  #findActiveIndex() {
    return Math.max(
      this.#tabs.findIndex(
        (tab) => tab.getAttribute("aria-current") === "true",
      ),
      0,
    );
  }

  #selectTab(index, moveFocus = false) {
    const tabs = this.#tabs;
    const panels = this.#panels;

    tabs.forEach((tab, i) => {
      if (i === index) {
        tab.setAttribute("aria-current", "true");
      } else {
        tab.removeAttribute("aria-current");
      }
    });

    panels.forEach((panel, i) => {
      panel.hidden = i !== index;
    });

    if (moveFocus) {
      this.#insertedHeadings[index]?.focus();

      this.dispatchEvent(
        new CustomEvent("tab-change", {
          bubbles: true,
          detail: {
            selectedTab: tabs[index],
            selectedTabLabel: tabs[index].textContent.trim(),
            selectedPanel: panels[index],
            selectedIndex: index,
          },
        }),
      );
    }
  }

  #setupEventListeners() {
    const { signal } = this.#abort;

    this.#list.addEventListener(
      "click",
      (e) => {
        const tab = e.target.closest("[data-js-tab]");
        if (!tab || !this.#list.contains(tab)) return;
        e.preventDefault();

        const index = this.#tabs.indexOf(tab);
        if (index === -1) return;
        this.#selectTab(index, true);
      },
      { signal },
    );
  }

  get #list() {
    return this.querySelector("[data-js-tab-list]");
  }

  get #tabs() {
    return Array.from(this.querySelectorAll("[data-js-tab]"));
  }

  get #panels() {
    return this.#tabs.map((tab) => {
      const hash = new URL(tab.href).hash;
      return hash ? this.querySelector(hash) : null;
    });
  }
}

customElements.define("dads-tab", Tab);
return { Tab };
})();

const { TabAria } = (() => {
class TabAria extends HTMLElement {
  #abort = null;

  connectedCallback() {
    this.#abort = new AbortController();
    this.#setupIds();
    this.#initializeVisibility();
    this.#setupEventListeners();
  }

  disconnectedCallback() {
    this.#abort.abort();
  }

  #setupIds() {
    const id = this.id || `dads-tab-${Math.random().toString(36).slice(-8)}`;
    const tabs = this.#tabs;
    const panels = this.#panels;

    tabs.forEach((tab, index) => {
      const tabId = `${id}-tab-${index}`;
      const href = tab.getAttribute("href");
      const hrefTarget = href?.startsWith("#") ? href.slice(1) : null;
      const panel = hrefTarget
        ? this.querySelector(`#${CSS.escape(hrefTarget)}[role="tabpanel"]`)
        : panels[index];
      const panelId = panel?.id || `${id}-panel-${index}`;

      tab.id = tabId;
      tab.setAttribute("aria-controls", panelId);

      if (panel) {
        panel.id = panelId;
        panel.setAttribute("aria-labelledby", tabId);
      }
    });
  }

  #initializeVisibility() {
    const tabs = this.#tabs;
    const panels = this.#panels;

    const selectedIndex = tabs.findIndex(
      (tab) => tab.getAttribute("aria-selected") === "true",
    );
    const activeIndex = selectedIndex >= 0 ? selectedIndex : 0;

    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", i === activeIndex ? "true" : "false");
      tab.setAttribute("tabindex", i === activeIndex ? "0" : "-1");
    });

    panels.forEach((panel, i) => {
      panel.hidden = i !== activeIndex;
    });
  }

  #setupEventListeners() {
    const { signal } = this.#abort;

    this.#tablist.addEventListener(
      "click",
      (e) => {
        const tab = e.target.closest('[role="tab"]');
        if (tab) this.#handleTabClick(e, tab);
      },
      { signal },
    );

    this.#tablist.addEventListener(
      "auxclick",
      (e) => {
        const tab = e.target.closest('[role="tab"]');
        if (tab) this.#handleTabAuxclick(e);
      },
      { signal },
    );

    this.#tablist.addEventListener(
      "keydown",
      (e) => {
        const tab = e.target.closest('[role="tab"]');
        if (tab) this.#handleTabKeydown(e);
      },
      { signal },
    );
  }

  #handleTabClick(event, tab) {
    event.preventDefault();
    this.selectTab(tab);
  }

  #handleTabAuxclick(event) {
    // ミドルクリック（新しいタブで開く）を抑制
    if (event.button === 1) {
      event.preventDefault();
    }
  }

  #handleTabKeydown(event) {
    const { key } = event;
    const isManual = this.#isManualActivation;

    const focusedTab = event.target.closest('[role="tab"]');
    if (!focusedTab) return;

    const tabs = this.#tabs;
    const currentIndex = tabs.indexOf(focusedTab);

    const activate = isManual
      ? (tab) => this.#focusTab(tab)
      : (tab) => this.selectTab(tab);

    if (key === "ArrowLeft" || key === "ArrowUp") {
      event.preventDefault();
      const prevIndex = currentIndex <= 0 ? tabs.length - 1 : currentIndex - 1;
      activate(tabs[prevIndex]);
    } else if (key === "ArrowRight" || key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = currentIndex >= tabs.length - 1 ? 0 : currentIndex + 1;
      activate(tabs[nextIndex]);
    } else if (key === "Home") {
      event.preventDefault();
      activate(tabs[0]);
    } else if (key === "End") {
      event.preventDefault();
      activate(tabs[tabs.length - 1]);
    } else if (key === " " && isManual) {
      event.preventDefault();
      this.selectTab(focusedTab);
    }
  }

  #focusTab(tab) {
    tab.focus();
  }

  selectTab(tab) {
    const panelId = tab.getAttribute("aria-controls");
    const panel = panelId
      ? this.querySelector(`#${CSS.escape(panelId)}`)
      : null;

    for (const t of this.#tabs) {
      t.setAttribute("aria-selected", "false");
      t.setAttribute("tabindex", "-1");
    }

    for (const p of this.#panels) {
      p.hidden = true;
    }

    tab.setAttribute("aria-selected", "true");
    tab.setAttribute("tabindex", "0");
    tab.focus();

    if (panel) {
      panel.hidden = false;
    }

    this.dispatchEvent(
      new CustomEvent("tab-change", {
        bubbles: true,
        detail: {
          selectedTab: tab,
          selectedTabLabel: tab.textContent.trim(),
          selectedPanel: panel,
          selectedIndex: this.#tabs.indexOf(tab),
        },
      }),
    );
  }

  get #tablist() {
    return this.querySelector('[role="tablist"]');
  }

  get #tabs() {
    return Array.from(this.querySelectorAll('[role="tab"]'));
  }

  get #panels() {
    return Array.from(this.querySelectorAll('[role="tabpanel"]'));
  }

  get #isManualActivation() {
    return this.getAttribute("data-activation") === "manual";
  }
}

customElements.define("dads-tab-aria", TabAria);
return { TabAria };
})();

(() => {
/*
 * タブを切り替えたとき、選択中の印を滑らせ、パネルの枠の高さをなめらかに変える。
 * tab.js か tab-aria.js と一緒に読み込む。切り替えそのものは、そちらが行う。
 */

/** 時間の変数をミリ秒で読む。CSSをまとめるツールは、620ms を .62s に書き換えることがある */
function readDuration(style, name) {
  const value = style.getPropertyValue(name).trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

const running = new WeakMap();

function findSelected(tabs) {
  return tabs.findIndex((tab) => tab.matches('[aria-selected="true"], [aria-current]'));
}

/** 選択中の印（タブの ::before）の、タブの並びの中での位置と大きさ */
function measureBar(tab, list) {
  const origin = list.getBoundingClientRect();
  const box = tab.getBoundingClientRect();
  const style = getComputedStyle(tab, "::before");
  const [x = 0, y = 0] =
    style.translate === "none" ? [] : style.translate.split(" ").map(Number.parseFloat);
  return {
    x: box.left - origin.left + Number.parseFloat(style.left) + x,
    y: box.top - origin.top + Number.parseFloat(style.top) + y,
    width: style.width,
    height: style.height,
  };
}

function follow(event) {
  const list = event.target.closest?.(".dads-tab__tab")?.closest(".dads-tab__list");
  const panels = list?.closest(".dads-tab")?.querySelector(".dads-tab__panels");
  if (!panels) return;

  const tabs = [...list.querySelectorAll(".dads-tab__tab")];
  const from = findSelected(tabs);
  if (from < 0) return;
  const oldBar = measureBar(tabs[from], list);
  const oldHeight = getComputedStyle(panels).height;

  // タブのスクリプトがパネルを入れ替えたあと、画面に出る前に動きを付ける
  requestAnimationFrame(() => {
    const to = findSelected(tabs);
    if (to < 0 || to === from) return;

    // 途中で切り替えたときは、前の動きを止めてから行き先を測る
    for (const animation of running.get(list) ?? []) animation.cancel();
    panels.style.setProperty("--lav-tab-direction", Math.sign(to - from));

    const style = getComputedStyle(panels);
    const slow = readDuration(style, "--lav-duration-slow");
    const easeOut = style.getPropertyValue("--lav-ease-out").trim();
    const easeSpring = style.getPropertyValue("--lav-ease-spring").trim();
    const bar = measureBar(tabs[to], list);

    running.set(list, [
      tabs[from].animate(
        { opacity: [0, 0] },
        { pseudoElement: "::before", duration: slow * 0.8 },
      ),
      tabs[to].animate(
        {
          opacity: [1, 1],
          scale: ["1", "1"],
          translate: [`${oldBar.x - bar.x}px ${oldBar.y - bar.y}px`, "0px 0px"],
          width: [oldBar.width, bar.width],
          height: [oldBar.height, bar.height],
        },
        { pseudoElement: "::before", duration: slow * 0.8, easing: easeSpring },
      ),
      panels.animate(
        { height: [oldHeight, style.height], overflow: ["clip", "clip"] },
        { duration: slow * 0.7, easing: easeOut },
      ),
    ]);
  });
}

document.addEventListener("click", follow, true);
document.addEventListener("keydown", follow, true);
})();

const { TextareaCounter } = (() => {
class TextareaCounter extends HTMLElement {
  #debounceTimer = 0;
  #announceTimer = 0;
  #abort = null;

  static defaultMessages = {
    error: {
      exceeded: "{count}文字超過しています",
    },
    announce: {
      exceeded: "{count}文字超過",
      remaining: "残り{count}文字",
    },
  };

  connectedCallback() {
    this.#render();
    this.#setupEventListeners();
    this.#update({ initial: true });
  }

  disconnectedCallback() {
    this.#abort?.abort();
    clearTimeout(this.#debounceTimer);
    clearTimeout(this.#announceTimer);
  }

  #render() {
    this.innerHTML = `
        <span class="dads-u-visually-hidden" aria-live="assertive" data-announcer="assertive"></span>
        <span class="dads-u-visually-hidden" aria-live="polite" data-announcer="polite"></span>
        <span data-count>${0} / ${this.#max}</span>
      `;
  }

  #setupEventListeners() {
    this.#abort = new AbortController();
    const signal = this.#abort.signal;

    this.#textarea?.addEventListener(
      "input",
      (e) => {
        if (!e.isComposing) {
          this.#update();
        }
      },
      { signal },
    );

    this.#textarea?.addEventListener("compositionend", () => this.#update(), {
      signal,
    });
  }

  #countTextLength(text) {
    return text.length;
  }

  #getMessage(category, key, variables = {}) {
    const datasetKey = `${category}${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    let template = this.dataset[datasetKey];

    if (!template) {
      template = TextareaCounter.defaultMessages[category]?.[key] || "";
    }

    return template.replace(/\{(\w+)\}/g, (match, variable) => {
      return variables[variable] !== undefined ? variables[variable] : match;
    });
  }

  #update({ initial = false } = {}) {
    const textarea = this.#textarea;
    const countEl = this.#countEl;
    if (!textarea || !countEl) return;

    const current = this.#countTextLength(textarea.value);
    const remaining = this.#max - current;
    const exceeded = remaining < 0;

    countEl.textContent = `${current} / ${this.#max}`;
    this.toggleAttribute("data-exceeded", exceeded);

    if (exceeded) {
      textarea.setCustomValidity(
        this.#getMessage("error", "exceeded", { count: Math.abs(remaining) }),
      );
    } else {
      textarea.setCustomValidity("");
    }

    if (!initial) {
      if (exceeded) {
        clearTimeout(this.#debounceTimer);
        this.#announce(this.#getAnnounceMessage(remaining, exceeded), true);
      } else {
        this.#scheduleAnnounce(remaining, exceeded);
      }
    }
  }

  #calcDelay(remaining) {
    if (remaining <= 1) return 1000;
    return Math.max(1, Math.log10(remaining)) * 1000;
  }

  #getAnnounceMessage(remaining, exceeded) {
    const key = exceeded ? "exceeded" : "remaining";
    return this.#getMessage("announce", key, { count: Math.abs(remaining) });
  }

  #announce(text, assertive = false) {
    clearTimeout(this.#announceTimer);

    const active = assertive ? "assertive" : "polite";
    const inactive = assertive ? "polite" : "assertive";
    this.#getAnnouncer(inactive).textContent = "";
    this.#getAnnouncer(active).textContent = "";

    this.#announceTimer = window.setTimeout(() => {
      this.#getAnnouncer(active).textContent = text;
    }, 100);
  }

  #scheduleAnnounce(remaining, exceeded) {
    clearTimeout(this.#debounceTimer);

    const delay = this.#calcDelay(remaining);

    this.#debounceTimer = window.setTimeout(() => {
      this.#announce(this.#getAnnounceMessage(remaining, exceeded));
    }, delay);
  }

  #getAnnouncer(type) {
    return this.querySelector(`[data-announcer="${type}"]`);
  }

  get #textarea() {
    const forId = this.getAttribute("for");
    if (!forId) return null;
    return document.getElementById(forId);
  }

  get #max() {
    return parseInt(this.getAttribute("max") ?? "0", 10);
  }

  get #countEl() {
    return this.querySelector("[data-count]");
  }
}

customElements.define("dads-textarea-counter", TextareaCounter);
return { TextareaCounter };
})();

(() => {
/*
 * 目次の、読んでいる見出しに印を付ける。スクロールすると、印が次の項目へ滑る。
 * 目次のリンクを押したときは、見出しまでなめらかに動く。
 * 読み込むだけで、href="#id" のリンクがある目次すべてで動く。
 */

function readEntries(toc) {
  return [...toc.querySelectorAll('.dads-link[href^="#"]')].flatMap((link) => {
    const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    return target ? [{ link, target }] : [];
  });
}

/** 画面の上から3割の線を越えた、最後の見出しを選ぶ */
function findCurrent(entries) {
  const line = window.innerHeight * 0.3;
  return entries.findLast(({ target }) => target.getBoundingClientRect().top <= line) ?? entries[0];
}

function update(toc) {
  const list = toc.querySelector(":scope > .dads-list");
  const entries = readEntries(toc);
  if (!list || !entries.length) return;

  const { link: current } = findCurrent(entries);
  for (const { link } of entries) {
    if (link === current) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  const { top, height } = current.getBoundingClientRect();
  list.style.setProperty("--_toc-top", `${top - list.getBoundingClientRect().top}px`);
  list.style.setProperty("--_toc-height", `${height}px`);
}

let frame = null;
function schedule() {
  frame ??= requestAnimationFrame(() => {
    frame = null;
    document.querySelectorAll(".dads-toc").forEach(update);
  });
}

addEventListener("scroll", schedule, { capture: true, passive: true });
addEventListener("resize", schedule);
document.fonts.ready.then(schedule);
schedule();

document.addEventListener("click", ({ target }) => {
  const toc = target.closest?.('.dads-toc .dads-link[href^="#"]')?.closest(".dads-toc");
  if (!toc || getComputedStyle(toc).getPropertyValue("--lav-motion").trim() === "0") return;
  const root = document.documentElement;
  root.style.scrollBehavior = "smooth";
  // 移動はこのあとブラウザが始める。始まったら元に戻す
  setTimeout(() => root.style.removeProperty("scroll-behavior"), 100);
});
})();

export { closeDialog, toggleMenuList, closeNotificationBanner };
