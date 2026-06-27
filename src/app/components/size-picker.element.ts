export function defineSizePickerElement(): void {
  if (customElements.get("size-picker")) {
    return;
  }

  class SizePickerElement extends HTMLElement {
    private readonly root = this.attachShadow({ mode: "open" });
    private selected = "";

    static get observedAttributes(): string[] {
      return ["variants", "stock", "selected"];
    }

    connectedCallback(): void {
      this.render();
    }

    attributeChangedCallback(): void {
      this.render();
    }

    private variants(): string[] {
      try {
        const raw = JSON.parse(this.getAttribute("variants") || "[]");
        return Array.isArray(raw) ? raw.map(String) : [];
      } catch {
        return [];
      }
    }

    private stock(): Record<string, number> {
      try {
        const raw = JSON.parse(this.getAttribute("stock") || "{}");
        return raw && typeof raw === "object" ? raw : {};
      } catch {
        return {};
      }
    }

    private choose(variant: string): void {
      if (Number(this.stock()[variant] || 0) <= 0) {
        return;
      }
      this.selected = variant;
      this.setAttribute("selected", variant);
      this.dispatchEvent(new CustomEvent("variantchange", {
        bubbles: true,
        composed: true,
        detail: { variant }
      }));
      this.render();
    }

    private render(): void {
      this.selected = this.getAttribute("selected") || this.selected;
      const stock = this.stock();
      const buttons = this.variants().map((variant) => {
        const disabled = Number(stock[variant] || 0) <= 0;
        const active = variant === this.selected;
        return `<button type="button" data-variant="${variant}" data-testid="size-option-${variant}" class="${active ? "active" : ""}" ${disabled ? "disabled" : ""}>
          <span>${variant}</span>
          <small>${disabled ? "Out" : `${stock[variant]} left`}</small>
        </button>`;
      }).join("");

      this.root.innerHTML = `
        <style>
          :host { display: block; }
          .wrap { display: flex; flex-wrap: wrap; gap: 8px; }
          button {
            background: #fff;
            border: 1px solid #d7e0e4;
            border-radius: 6px;
            color: #26343a;
            cursor: pointer;
            display: grid;
            font: inherit;
            font-weight: 800;
            min-height: 50px;
            min-width: 68px;
            padding: 7px 10px;
          }
          button.active { background: #dcefed; border-color: #93c7c1; color: #0c514b; }
          button:disabled { cursor: not-allowed; opacity: 0.45; }
          small { color: #5b6d76; font-size: 11px; font-weight: 700; }
        </style>
        <div class="wrap" part="button-row">${buttons}</div>
      `;

      this.root.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", () => this.choose(String(button.getAttribute("data-variant") || "")));
      });
    }
  }

  customElements.define("size-picker", SizePickerElement);
}
