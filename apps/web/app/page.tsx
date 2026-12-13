"use client";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Product = {
  id: string;
  variantId: string | null;
  name: string;
  category: string;
  categorySlug: string;
  price: number;
  description: string;
  image: string;
  imageAlt: string;
  media: Array<{ url: string; alt: string; mediaType: "IMAGE" | "VIDEO" }>;
  stockQuantity: number;
  weightGrams: number | null;
  tone: string;
  tag?: string;
};

type CatalogProduct = Omit<
  Product,
  "category" | "categorySlug" | "tone" | "tag"
> & {
  category: { id: string; name: string; slug: string };
};

type CreatedOrder = {
  orderNumber: string;
  currency: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  items: Array<{
    productNameSnapshot: string;
    unitPriceSnapshot: number;
    quantity: number;
  }>;
};

const categoryIcons: Record<string, string> = {
  "Tout voir": "✳",
  Maison: "⌂",
  Tech: "⌁",
  Style: "◇",
  "Bien-être": "✧",
};
const categoryTones: Record<string, string> = {
  maison: "sage",
  tech: "sand",
  style: "rose",
  "bien-etre": "mint",
};
const formatPrice = (price: number) =>
  `${new Intl.NumberFormat("fr-FR").format(price)} FCFA`;

function ArrowIcon({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {diagonal ? (
        <path d="M7 17 17 7M7 7h10v10" />
      ) : (
        <path d="M5 12h14m-6-6 6 6-6 6" />
      )}
    </svg>
  );
}

function BagIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 8h14l1 13H4L5 8Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9v11h14V9M9 20v-6h6v6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function ExploreIcon() {
  return (
    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("Tout voir");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState(["Tout voir"]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [newsletterMessage, setNewsletterMessage] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [wholesalePending, setWholesalePending] = useState(false);
  const [wholesaleError, setWholesaleError] = useState("");
  const [wholesaleMessage, setWholesaleMessage] = useState("");
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const productDetailsCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCatalog() {
      try {
        const [categoryResponse, productResponse] = await Promise.all([
          fetch("/api/v1/catalog/categories"),
          fetch("/api/v1/catalog/products?page=1&pageSize=100"),
        ]);
        if (!categoryResponse.ok || !productResponse.ok) {
          throw new Error("Le catalogue est momentanément indisponible.");
        }

        const categoryData = (await categoryResponse.json()) as Array<{
          id: string;
          name: string;
          slug: string;
        }>;
        const productData = (await productResponse.json()) as {
          items: CatalogProduct[];
        };
        if (cancelled) return;

        setCategories(["Tout voir", ...categoryData.map((item) => item.name)]);
        setProducts(
          productData.items.map((item) => ({
            ...item,
            category: item.category.name,
            categorySlug: item.category.slug,
            tone: categoryTones[item.category.slug] ?? "sand",
          })),
        );
      } catch {
        if (!cancelled) {
          setCatalogError("Le catalogue n’a pas pu être chargé. Réessayez dans un instant.");
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (mobileSearchOpen) mobileSearchRef.current?.focus();
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!cartOpen) return;
    const activeElement = document.activeElement;
    const restoreFocus =
      activeElement instanceof HTMLElement ? activeElement : null;
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setCartOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      restoreFocus?.focus();
    };
  }, [cartOpen]);

  useEffect(() => {
    if (!selectedProduct) return;
    const activeElement = document.activeElement;
    const restoreFocus =
      activeElement instanceof HTMLElement ? activeElement : null;
    productDetailsCloseRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedProduct(null);
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      restoreFocus?.focus();
    };
  }, [selectedProduct]);

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    return products.filter((product) => {
      const matchesCategory =
        activeCategory === "Tout voir" || product.category === activeCategory;
      const matchesSearch =
        !query ||
        `${product.name} ${product.category}`.toLocaleLowerCase("fr").includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, products, search]);

  const cartItems = products.filter((product) => cart[product.id]);
  const itemCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const subtotal = cartItems.reduce(
    (sum, product) => sum + product.price * cart[product.id],
    0,
  );
  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(
    /\D/g,
    "",
  );
  const whatsappContactUrl = `https://wa.me/${whatsappNumber ?? ""}?text=${encodeURIComponent("Bonjour LABOUTIK, j’ai une question.")}`;

  function addToCart(productId: string) {
    const product = products.find((item) => item.id === productId);
    if (!product || !product.variantId) return;
    if ((cart[productId] ?? 0) >= product.stockQuantity) {
      setCheckoutError(`Il ne reste que ${product.stockQuantity} article(s) en stock.`);
      setCartOpen(true);
      return;
    }
    setCart((current) => ({
      ...current,
      [productId]: (current[productId] ?? 0) + 1,
    }));
    setCheckoutError("");
    setCheckoutMessage("");
    setCartOpen(true);
  }

  function updateQuantity(productId: string, change: number) {
    const product = products.find((item) => item.id === productId);
    if (
      change > 0 &&
      product &&
      (cart[productId] ?? 0) >= product.stockQuantity
    ) {
      setCheckoutError(`Il ne reste que ${product.stockQuantity} article(s) en stock.`);
      return;
    }
    setCart((current) => {
      const nextQuantity = (current[productId] ?? 0) + change;
      if (nextQuantity <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      return { ...current, [productId]: nextQuantity };
    });
  }

  async function submitCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCheckoutError("");
    setCheckoutMessage("");

    const formData = new FormData(event.currentTarget);
    const customerName = String(formData.get("customerName") ?? "").trim();
    const customerPhone = String(formData.get("customerPhone") ?? "").trim();
    const deliveryAddress = String(formData.get("deliveryAddress") ?? "").trim();
    const orderItems = cartItems.map((product) => ({
      variantId: product.variantId,
      quantity: cart[product.id],
    }));

    if (orderItems.some((item) => !item.variantId)) {
      setCheckoutError("Un article de votre panier n’est plus disponible.");
      return;
    }

    setCheckoutPending(true);
    try {
      const response = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          deliveryAddress,
          items: orderItems,
        }),
      });
      const responseData = (await response.json()) as
        | CreatedOrder
        | { message?: string | string[] };

      if (!response.ok || !("orderNumber" in responseData)) {
        const message =
          "message" in responseData
            ? Array.isArray(responseData.message)
              ? responseData.message.join(" ")
              : responseData.message
            : undefined;
        throw new Error(message || "La commande n’a pas pu être enregistrée.");
      }

      const orderMessage = [
        `Bonjour LABOUTIK, je souhaite confirmer la commande ${responseData.orderNumber}.`,
        `Nom : ${customerName}`,
        `Téléphone : ${customerPhone}`,
        `Adresse de livraison : ${deliveryAddress}`,
        ...responseData.items.map(
          (item) =>
            `- ${item.productNameSnapshot} x${item.quantity} : ${formatPrice(item.unitPriceSnapshot * item.quantity)}`,
        ),
        `Sous-total : ${formatPrice(responseData.subtotal)}`,
        `Total hors livraison : ${formatPrice(responseData.total)}`,
        "Merci de me confirmer la disponibilité et les frais de livraison.",
      ].join("\n");

      setCart({});
      if (whatsappNumber) {
        window.location.assign(
          `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(orderMessage)}`,
        );
      } else {
        setCheckoutMessage(
          `Commande ${responseData.orderNumber} enregistrée. Le numéro WhatsApp de la boutique reste à configurer.`,
        );
      }
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : "La commande n’a pas pu être enregistrée. Réessayez.",
      );
    } finally {
      setCheckoutPending(false);
    }
  }

  async function submitWholesaleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setWholesaleError("");
    setWholesaleMessage("");
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const business = String(formData.get("business") ?? "").trim();
    const request = String(formData.get("request") ?? "").trim();
    setWholesalePending(true);
    try {
      const response = await fetch("/api/v1/wholesale-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          businessName: business || undefined,
          requestDetails: request,
        }),
      });
      const responseData = (await response.json()) as
        | { reference: string }
        | { message?: string | string[] };

      if (!response.ok || !("reference" in responseData)) {
        const message =
          "message" in responseData
            ? Array.isArray(responseData.message)
              ? responseData.message.join(" ")
              : responseData.message
            : undefined;
        throw new Error(message || "La demande n’a pas pu être enregistrée.");
      }

      const message = [
        "Bonjour LABOUTIK, je souhaite obtenir des informations pour un achat en gros.",
        `Référence : ${responseData.reference}`,
        `Nom : ${name}`,
        business ? `Entreprise : ${business}` : "",
        `Produits et quantités souhaités : ${request}`,
      ]
        .filter(Boolean)
        .join("\n");

      form.reset();
      if (whatsappNumber) {
        window.location.assign(
          `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`,
        );
      } else {
        setWholesaleMessage(
          `Demande ${responseData.reference} enregistrée. Le numéro WhatsApp de la boutique reste à configurer.`,
        );
      }
    } catch (error) {
      setWholesaleError(
        error instanceof Error
          ? error.message
          : "La demande n’a pas pu être enregistrée. Réessayez.",
      );
    } finally {
      setWholesalePending(false);
    }
  }

  return (
    <main id="top">
      <div className="announcement">
        <span>Les trouvailles LABOUTIK, choisies avec soin</span>
        <span className="announcement-separator">·</span>
        <a href="#grossiste">Professionnels : découvrez l’espace grossiste <ArrowIcon /></a>
      </div>

      <header className="site-header">
        <a className="wordmark" href="#" aria-label="LABOUTIK, accueil">
          LABOUTIK<span>.</span>
        </a>
        <nav className="main-nav" aria-label="Navigation principale">
          <a href="#selection">La sélection</a>
          <a href="#selection" onClick={() => setActiveCategory("Maison")}>
            Maison
          </a>
          <a href="#selection" onClick={() => setActiveCategory("Style")}>
            Style
          </a>
          <a className="nav-wholesale" href="#grossiste">Grossiste</a>
          <a href="#histoire">Notre histoire</a>
        </nav>
        <div className="header-actions">
          <label className="search-box">
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 4 4" />
            </svg>
            <input
              aria-label="Rechercher un produit"
              placeholder="Rechercher"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <button
            className="cart-button"
            onClick={() => setCartOpen(true)}
            aria-label={`Ouvrir le panier, ${itemCount} article${itemCount > 1 ? "s" : ""}`}
          >
            <BagIcon />
            <span>Panier</span>
            <span className="cart-count">{itemCount}</span>
          </button>
        </div>
      </header>
      {mobileSearchOpen && (
        <form className="mobile-search-panel" role="search" onSubmit={(event) => event.preventDefault()}>
          <SearchIcon />
          <input
            ref={mobileSearchRef}
            aria-label="Rechercher un produit"
            placeholder="Que recherchez-vous ?"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="button" onClick={() => setMobileSearchOpen(false)} aria-label="Fermer la recherche">×</button>
        </form>
      )}

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-mark" /> LES TROUVAILLES LABOUTIK</p>
          <h1>
            Le petit truc
            <br />
            qui change <em>tout.</em>
          </h1>
          <p className="hero-description">
            Des objets bien pensés, des prix doux et des découvertes qu’on aime
            garder. Le quotidien mérite mieux que l’ordinaire.
          </p>
          <a className="button button-dark" href="#selection">
            Découvrir la sélection <ArrowIcon />
          </a>
          <div className="hero-proof">
            <span className="proof-sparkle">✳</span>
            <p>Des idées utiles, choisies avec soin</p>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-image" role="img" aria-label="Une sélection d'objets lifestyle dans un intérieur lumineux" />
          <div className="hero-sticker">
            <span>des trouvailles</span>
            <strong>qui ont<br />du sens</strong>
            <span className="sticker-star">✳</span>
          </div>
          <div className="hero-image-caption">
            <span>LABOUTIK · ÉDITO</span>
            <span>Les essentiels du moment</span>
          </div>
        </div>
        <span className="hero-side-note">SÉLECTIONNÉ AVEC SOIN · LIVRÉ CHEZ VOUS</span>
      </section>

      <section className="benefits" aria-label="Nos engagements">
        <div className="benefit-item">
          <span className="benefit-icon">✳</span>
          <div><strong>Choisi avec soin</strong><span>Des objets qu’on aime vraiment</span></div>
        </div>
        <div className="benefit-item">
          <span className="benefit-icon">↗</span>
          <div><strong>Livraison suivie</strong><span>On vous tient au courant</span></div>
        </div>
        <div className="benefit-item">
          <span className="benefit-icon">♡</span>
          <div><strong>À votre écoute</strong><span>Un vrai contact, sur WhatsApp</span></div>
        </div>
        <div className="benefit-item">
          <span className="benefit-icon">⌁</span>
          <div><strong>Commande accompagnée</strong><span>On confirme tout ensemble</span></div>
        </div>
      </section>

      <section className="wholesale section-shell" id="grossiste">
        <div className="wholesale-copy">
          <p className="eyebrow">LABOUTIK POUR LES PROFESSIONNELS</p>
          <h2>Vos prochaines bonnes affaires, <em>en gros.</em></h2>
          <p className="wholesale-description">
            Vous avez une boutique ou un projet d’achat en volume ? Partagez
            vos besoins avec nous : nous vous répondrons avec les disponibilités,
            les quantités et les conditions adaptées à votre demande.
          </p>
          <div className="wholesale-points">
            <div><span>01</span><p><strong>Vous nous dites ce qu’il vous faut</strong><small>Produits, assortiment et quantités souhaités.</small></p></div>
            <div><span>02</span><p><strong>Nous préparons votre demande</strong><small>Disponibilités et conditions à confirmer ensemble.</small></p></div>
            <div><span>03</span><p><strong>Vous échangez directement avec LABOUTIK</strong><small>Un suivi personnalisé sur WhatsApp.</small></p></div>
          </div>
        </div>
        <form className="wholesale-form" onSubmit={submitWholesaleRequest}>
          <div className="wholesale-form-heading">
            <span className="wholesale-form-icon"><BagIcon /></span>
            <div>
              <p className="eyebrow">DEMANDE PROFESSIONNELLE</p>
              <h3>Parlons de votre projet</h3>
            </div>
          </div>
          <label htmlFor="wholesale-name">Votre nom</label>
          <input id="wholesale-name" name="name" autoComplete="name" placeholder="Ex. Awa Ndiaye" required />
          <label htmlFor="wholesale-business">Nom de votre boutique <span>(facultatif)</span></label>
          <input id="wholesale-business" name="business" autoComplete="organization" placeholder="Ex. Boutique Awa" />
          <label htmlFor="wholesale-request">Produits et quantités souhaités</label>
          <textarea id="wholesale-request" name="request" rows={3} minLength={10} maxLength={2000} placeholder="Décrivez votre besoin, même approximativement" required />
          <button className="button button-dark wholesale-submit" type="submit" disabled={wholesalePending}>
            {wholesalePending
              ? "Enregistrement…"
              : whatsappNumber
                ? "Demander un devis sur WhatsApp"
                : "Enregistrer ma demande"} <ArrowIcon diagonal />
          </button>
          {wholesaleError && <p className="wholesale-feedback" role="alert">{wholesaleError}</p>}
          {wholesaleMessage && <p className="wholesale-feedback" role="status">{wholesaleMessage}</p>}
          <p className="wholesale-disclaimer">Votre demande est enregistrée avant l’ouverture de WhatsApp. Les disponibilités et conditions sont confirmées avec l’équipe LABOUTIK.</p>
        </form>
      </section>

      <section className="collection section-shell" id="selection">
        <div className="section-heading">
          <div>
            <p className="eyebrow">LE BONHEUR EST DANS LE DÉTAIL</p>
            <h2>Nos pépites <em>du moment</em></h2>
          </div>
          <a className="text-link" href="#selection">
            Voir toute la sélection <ArrowIcon />
          </a>
        </div>
        <div className="collection-controls">
          <nav className="category-tabs" aria-label="Catégories de produits">
            {categories.map((category) => (
              <button
                key={category}
                className={`category-tab${activeCategory === category ? " active" : ""}`}
                onClick={() => setActiveCategory(category)}
                aria-pressed={activeCategory === category}
              >
                <span className="category-tab-glyph" aria-hidden="true">{categoryIcons[category] ?? "✧"}</span>
                <span className="category-tab-label">{category}</span>
                <span className="category-tab-count">
                  {category === "Tout voir"
                    ? products.length
                    : products.filter((product) => product.category === category).length}
                </span>
              </button>
            ))}
          </nav>
          <span className="results-count" aria-live="polite">{visibleProducts.length} articles</span>
        </div>
        <p className="catalogue-note">
          {catalogLoading
            ? "Chargement de la sélection…"
            : catalogError || "Prix en FCFA. Livraison et disponibilité confirmées avec vous."}
        </p>

        {catalogLoading ? (
          <p className="catalogue-state" role="status">Nous préparons les trouvailles LABOUTIK…</p>
        ) : catalogError ? (
          <p className="catalogue-state" role="alert">{catalogError}</p>
        ) : visibleProducts.length > 0 ? (
          <div className="product-grid">
            {visibleProducts.map((product) => (
              <article className="product-card" key={product.id}>
                <div className={`product-image ${product.tone}`}>
                  {product.media[0]?.mediaType === "VIDEO" ? (
                    <video
                      src={product.media[0].url}
                      aria-label={product.media[0].alt || product.name}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  ) : (
                    <img src={product.image} alt={product.imageAlt} loading="lazy" />
                  )}
                  {product.tag && <span className="product-tag">{product.tag}</span>}
                  <button
                    className="quick-add"
                    onClick={() => addToCart(product.id)}
                    aria-label={
                      product.variantId
                        ? `Ajouter ${product.name} au panier`
                        : `${product.name}, épuisé`
                    }
                    disabled={!product.variantId}
                  >
                    <span>{product.variantId ? "+" : "×"}</span>
                  </button>
                </div>
                <div className="product-info">
                  <div className="product-title-row">
                    <div>
                      <p className="product-category">{product.category}</p>
                      <h3>{product.name}</h3>
                    </div>
                  </div>
                  <div className="product-price-row">
                    <span className="product-price">{formatPrice(product.price)}</span>
                    {!product.variantId && <span className="product-out-of-stock">Épuisé</span>}
                  </div>
                  <button
                    className="product-details-link"
                    type="button"
                    onClick={() => setSelectedProduct(product)}
                  >
                    Détails du produit
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-search">
            <p>Aucune pépite trouvée pour « {search} ».</p>
            <button onClick={() => setSearch("")}>Effacer la recherche</button>
          </div>
        )}
      </section>

      <section className="story" id="histoire">
        <div className="story-image" role="img" aria-label="Objets choisis avec soin pour la maison" />
        <div className="story-copy">
          <p className="eyebrow">PLUS QU’UNE BOUTIQUE</p>
          <h2>On aime les choses simples. Et les belles <em>trouvailles.</em></h2>
          <p>
            LABOUTIK, c’est une sélection à taille humaine d’objets utiles, jolis,
            et accessibles. On cherche, on compare, on choisit — pour que vous
            puissiez simplement trouver votre prochain coup de cœur.
          </p>
          <a className="text-link" href="#selection">
            En savoir plus sur LABOUTIK <ArrowIcon />
          </a>
        </div>
      </section>

      <section className="newsletter">
        <p className="eyebrow">UN PEU DE LABOUTIK DANS VOTRE BOÎTE MAIL</p>
        <h2>Les bonnes nouvelles, <em>pas les spams.</em></h2>
        <p>Nos nouvelles trouvailles et quelques surprises, de temps en temps.</p>
        <form
          className="newsletter-form"
          onSubmit={(event) => {
            event.preventDefault();
            setNewsletterMessage("L’inscription à la newsletter sera disponible bientôt.");
          }}
        >
          <label className="sr-only" htmlFor="newsletter-email">Votre adresse e-mail</label>
          <input id="newsletter-email" type="email" placeholder="Votre adresse e-mail" />
          <button type="submit" aria-label="S’inscrire à la newsletter"><ArrowIcon /></button>
        </form>
        <span className="newsletter-note" aria-live="polite">
          {newsletterMessage || "La newsletter sera activée au lancement."}
        </span>
      </section>

      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-brand">
            <a className="wordmark" href="#">LABOUTIK<span>.</span></a>
            <p>Les bonnes trouvailles,<br />au bon endroit.</p>
          </div>
          <div className="footer-column">
            <strong>La boutique</strong>
            <a href="#selection">Tous les produits</a>
            <a href="#selection">Nouveautés</a>
            <a href="#selection">Nos favoris</a>
          </div>
          <div className="footer-column">
            <strong>Besoin d’aide ?</strong>
            <a href="#histoire">Nous contacter</a>
            <a href="#histoire">Livraison & suivi</a>
            <a href="#histoire">Retours & échanges</a>
            <a href="#grossiste">Espace grossiste</a>
          </div>
          <div className="footer-column">
            <strong>Suivez LABOUTIK</strong>
            <a href="#histoire">Instagram <ArrowIcon diagonal /></a>
            <a href={whatsappContactUrl} target="_blank" rel="noreferrer">WhatsApp <ArrowIcon diagonal /></a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 LABOUTIK. Tous droits réservés.</span>
          <span>Pensé avec soin.</span>
          <div><a href="#histoire">Confidentialité</a><a href="#histoire">Conditions de vente</a></div>
        </div>
      </footer>

      <a
        className="whatsapp-float"
        href={whatsappContactUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="Contacter LABOUTIK sur WhatsApp"
      >
        <svg className="whatsapp-symbol" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.2 11.5a8.2 8.2 0 0 1-12.1 7.2L3 20l1.3-4.8a8.2 8.2 0 1 1 15.9-3.7Z" />
          <path d="M8.8 8.5c.3-.6.7-.5 1-.2l.8 1.2c.2.3.1.6-.2.9l-.5.5c.5 1 1.3 1.8 2.3 2.3l.5-.5c.3-.3.6-.4.9-.2l1.2.8c.3.2.4.7.2 1-.4.7-1.1 1-1.8.9-2.8-.5-5.8-3.5-6.3-6.3-.1-.6.2-1.4.9-1.8Z" />
        </svg>
        <span>On vous répond sur WhatsApp</span>
        <ArrowIcon diagonal />
      </a>

      <nav className="mobile-tab-bar" aria-label="Navigation mobile">
        <a href="#top" aria-label="Accueil" aria-current="page">
          <HomeIcon />
          <span>Accueil</span>
        </a>
        <a href="#selection" aria-label="Explorer le catalogue" onClick={() => setMobileSearchOpen(false)}>
          <ExploreIcon />
          <span>Explorer</span>
        </a>
        <button
          type="button"
          aria-label="Rechercher un produit"
          aria-expanded={mobileSearchOpen}
          onClick={() => setMobileSearchOpen((open) => !open)}
        >
          <SearchIcon />
          <span>Recherche</span>
        </button>
        <button type="button" aria-label={`Ouvrir le panier, ${itemCount} article${itemCount === 1 ? "" : "s"}`} onClick={() => setCartOpen(true)}>
          <span className="mobile-bag-icon"><BagIcon />{itemCount > 0 && <span>{itemCount}</span>}</span>
          <span>Panier</span>
        </button>
      </nav>

      {selectedProduct && (
        <div
          className="product-detail-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedProduct(null);
          }}
        >
          <section
            className="product-detail-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-detail-title"
          >
            <button
              ref={productDetailsCloseRef}
              className="product-detail-close"
              type="button"
              aria-label="Fermer les détails du produit"
              onClick={() => setSelectedProduct(null)}
            >
              ×
            </button>
            <div className="product-detail-gallery">
              {selectedProduct.media.map((media, index) => (
                <div className="product-detail-media" key={`${media.url}-${index}`}>
                  {media.mediaType === "VIDEO" ? (
                    <video src={media.url} controls playsInline preload="metadata" />
                  ) : (
                    <img src={media.url} alt={media.alt || selectedProduct.name} />
                  )}
                </div>
              ))}
            </div>
            <div className="product-detail-copy">
              <p className="eyebrow">{selectedProduct.category}</p>
              <h2 id="product-detail-title">{selectedProduct.name}</h2>
              <strong>{formatPrice(selectedProduct.price)}</strong>
              <p>{selectedProduct.description}</p>
              <div className="product-detail-meta">
                <span>{selectedProduct.stockQuantity > 0 ? `${selectedProduct.stockQuantity} en stock` : "Épuisé"}</span>
                <span>{selectedProduct.weightGrams === null ? "Poids à préciser" : `${selectedProduct.weightGrams} g`}</span>
              </div>
              <button
                type="button"
                className="button button-dark"
                disabled={!selectedProduct.variantId}
                onClick={() => {
                  addToCart(selectedProduct.id);
                  setSelectedProduct(null);
                }}
              >
                {selectedProduct.variantId ? "Ajouter au panier" : "Indisponible"}
              </button>
            </div>
          </section>
        </div>
      )}

      {cartOpen && (
        <div className="drawer-backdrop" onClick={() => setCartOpen(false)}>
          <aside
            className="cart-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">VOTRE SÉLECTION</p>
                <h2 id="cart-title">Votre panier <span>({itemCount})</span></h2>
              </div>
              <button ref={closeButtonRef} className="drawer-close" onClick={() => setCartOpen(false)} aria-label="Fermer le panier">×</button>
            </div>
            {checkoutMessage && <p className="checkout-message" role="status">{checkoutMessage}</p>}
            {cartItems.length === 0 ? (
              <div className="cart-empty">
                <span className="cart-empty-icon"><BagIcon /></span>
                <h3>Il est encore tout léger.</h3>
                <p>Ajoutez une trouvaille qui vous plaît, on la garde au chaud ici.</p>
                <button className="button button-dark" onClick={() => setCartOpen(false)}>
                  Explorer la sélection <ArrowIcon />
                </button>
              </div>
            ) : (
              <>
                <div className="cart-lines">
                  {cartItems.map((product) => (
                    <div className="cart-line" key={product.id}>
                      {product.media[0]?.mediaType === "VIDEO" ? (
                        <video src={product.media[0].url} aria-hidden="true" muted playsInline />
                      ) : (
                        <img src={product.image} alt="" />
                      )}
                      <div className="cart-line-details">
                        <span className="product-category">{product.category}</span>
                        <strong>{product.name}</strong>
                        <span className="cart-line-price">{formatPrice(product.price)}</span>
                        <div className="quantity-control">
                          <button onClick={() => updateQuantity(product.id, -1)} aria-label={`Retirer un ${product.name}`}>−</button>
                          <span>{cart[product.id]}</span>
                          <button onClick={() => updateQuantity(product.id, 1)} aria-label={`Ajouter un ${product.name}`}>+</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <form className="cart-summary cart-checkout-form" onSubmit={submitCheckout}>
                  <div><span>Sous-total</span><strong>{formatPrice(subtotal)}</strong></div>
                  <p>Livraison et détails confirmés avec vous sur WhatsApp.</p>
                  <div className="checkout-fields">
                    <label htmlFor="checkout-name">Votre nom</label>
                    <input id="checkout-name" name="customerName" autoComplete="name" minLength={2} maxLength={100} required />
                    <label htmlFor="checkout-phone">Votre téléphone</label>
                    <input id="checkout-phone" name="customerPhone" type="tel" autoComplete="tel" minLength={8} maxLength={20} required />
                    <label htmlFor="checkout-address">Adresse de livraison</label>
                    <textarea id="checkout-address" name="deliveryAddress" autoComplete="street-address" rows={2} minLength={5} maxLength={500} required />
                  </div>
                  {checkoutError && <p className="checkout-error" role="alert">{checkoutError}</p>}
                  <button className="button button-dark checkout-button" type="submit" disabled={checkoutPending}>
                    {checkoutPending ? "Enregistrement…" : "Enregistrer et continuer sur WhatsApp"} <ArrowIcon diagonal />
                  </button>
                  <button className="continue-shopping" type="button" onClick={() => setCartOpen(false)}>Continuer mes trouvailles</button>
                </form>
              </>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
