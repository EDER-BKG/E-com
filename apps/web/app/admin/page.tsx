"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Session = {
  accessToken: string;
  user: { id: string; email: string; name: string; role: string };
};
type MediaKind = "IMAGE" | "VIDEO";
type ProductMedia = { url: string; alt: string; mediaType: MediaKind };
type Category = { id: string; name: string; slug: string };
type AdminProduct = {
  id: string;
  name: string;
  slug: string;
  description: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  basePrice: number;
  weightGrams: number | null;
  category: Category;
  images: ProductMedia[];
  variants: Array<{ id: string; sku: string; stockQuantity: number }>;
};
type AdminOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  status: string;
  total: number;
  currency: string;
  createdAt: string;
  items: Array<{
    productNameSnapshot: string;
    quantity: number;
    unitPriceSnapshot: number;
  }>;
};
type WholesaleInquiry = {
  id: string;
  reference: string;
  name: string;
  businessName: string | null;
  requestDetails: string;
  status: "NEW" | "CONTACTED" | "CLOSED";
  createdAt: string;
};
type ProductDraft = {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  price: string;
  stockQuantity: string;
  expectedStockQuantity: string | null;
  weightGrams: string;
  sku: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  media: ProductMedia[];
};
type AdminTab = "products" | "orders" | "wholesale";

const orderTransitions: Record<string, string[]> = {
  PENDING_CONTACT: ["AWAITING_PAYMENT", "PAID", "CANCELLED"],
  AWAITING_PAYMENT: ["PAID", "PAYMENT_FAILED", "CANCELLED"],
  PAID: ["SENT_TO_SUPPLIER", "REFUNDED"],
  SENT_TO_SUPPLIER: ["SHIPPED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  PAYMENT_FAILED: ["AWAITING_PAYMENT", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
};
const statusLabels: Record<string, string> = {
  DRAFT: "Brouillon",
  ACTIVE: "En ligne",
  ARCHIVED: "Archivé",
  PENDING_CONTACT: "À confirmer",
  AWAITING_PAYMENT: "En attente de paiement",
  PAID: "Payée",
  SENT_TO_SUPPLIER: "Chez le fournisseur",
  SHIPPED: "Expédiée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
  PAYMENT_FAILED: "Paiement échoué",
  REFUNDED: "Remboursée",
  NEW: "Nouvelle",
  CONTACTED: "Contactée",
  CLOSED: "Clôturée",
};

const formatPrice = (amount: number) =>
  `${new Intl.NumberFormat("fr-FR").format(amount)} FCFA`;

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function emptyDraft(categoryId = ""): ProductDraft {
  return {
    id: null,
    name: "",
    slug: "",
    description: "",
    categoryId,
    price: "",
    stockQuantity: "0",
    expectedStockQuantity: null,
    weightGrams: "",
    sku: "",
    status: "ACTIVE",
    media: [{ url: "", alt: "", mediaType: "IMAGE" }],
  };
}

async function responseData<T extends object>(response: Response): Promise<T> {
  const data = (await response.json()) as
    | T
    | { message?: string | string[] };
  if (!response.ok) {
    const message = "message" in data ? data.message : undefined;
    throw new Error(
      Array.isArray(message)
        ? message.join(" ")
        : message || "La requête a échoué.",
    );
  }
  return data as T;
}

export default function AdminPage() {
  const [accessToken, setAccessToken] = useState("");
  const [sessionChecking, setSessionChecking] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginPending, setLoginPending] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [activeTab, setActiveTab] = useState<AdminTab>("products");
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [inquiries, setInquiries] = useState<WholesaleInquiry[]>([]);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft());
  const [slugEdited, setSlugEdited] = useState(false);
  const [formPending, setFormPending] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [uploadingMediaIndex, setUploadingMediaIndex] = useState<number | null>(null);
  const [statusSelections, setStatusSelections] = useState<Record<string, string>>({});
  const tokenRef = useRef<string | null>(null);
  const sessionAttempted = useRef(false);
  const originalMediaUrlsRef = useRef<string[]>([]);
  const uploadedMediaUrlsRef = useRef(new Set<string>());

  const refreshSession = useCallback(async () => {
    const response = await fetch("/api/v1/auth/refresh", { method: "POST" });
    if (!response.ok) {
      tokenRef.current = null;
      setAccessToken("");
      return null;
    }

    const session = await responseData<Session>(response);
    if (session.user.role !== "ADMIN") {
      tokenRef.current = null;
      setAccessToken("");
      return null;
    }

    tokenRef.current = session.accessToken;
    setAccessToken(session.accessToken);
    setAdminName(session.user.name);
    return session.accessToken;
  }, []);

  const adminRequest = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const send = (token: string) => {
        const headers = new Headers(init.headers);
        headers.set("Authorization", `Bearer ${token}`);
        return fetch(path, {
          ...init,
          credentials: "same-origin",
          headers,
        });
      };

      let token = tokenRef.current;
      if (!token) throw new Error("Connectez-vous pour continuer.");
      let response = await send(token);
      if (response.status === 401) {
        token = await refreshSession();
        if (!token) throw new Error("Votre session a expiré. Reconnectez-vous.");
        response = await send(token);
      }
      return response;
    },
    [refreshSession],
  );

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError("");
    try {
      const [productResponse, categoryResponse, orderResponse, inquiryResponse] =
        await Promise.all([
          adminRequest("/api/v1/admin/products"),
          adminRequest("/api/v1/admin/products/categories"),
          adminRequest("/api/v1/admin/orders?page=1&pageSize=100"),
          adminRequest("/api/v1/admin/wholesale-inquiries"),
        ]);
      const [productData, categoryData, orderData, inquiryData] =
        await Promise.all([
          responseData<AdminProduct[]>(productResponse),
          responseData<Category[]>(categoryResponse),
          responseData<{ items: AdminOrder[] }>(orderResponse),
          responseData<WholesaleInquiry[]>(inquiryResponse),
        ]);
      setProducts(productData);
      setCategories(categoryData);
      setOrders(orderData.items);
      setInquiries(inquiryData);
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Impossible de charger l’administration.",
      );
    } finally {
      setDashboardLoading(false);
    }
  }, [adminRequest]);

  async function deleteUnusedUploads(urls: string[]): Promise<string[]> {
    const failed: string[] = [];
    for (const url of new Set(urls)) {
      if (!url.startsWith("/uploads/")) continue;
      const filename = url.slice("/uploads/".length);
      try {
        const response = await adminRequest(
          `/api/v1/admin/products/media/${encodeURIComponent(filename)}`,
          { method: "DELETE" },
        );
        if (!response.ok) {
          await responseData<{}>(response);
          failed.push(url);
        }
      } catch {
        failed.push(url);
      }
    }
    return failed;
  }

  async function uploadMedia(
    index: number,
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setUploadingMediaIndex(index);
    setFormError("");
    const body = new FormData();
    body.append("file", file);
    try {
      const response = await adminRequest("/api/v1/admin/products/media", {
        method: "POST",
        body,
      });
      const uploaded = await responseData<{
        url: string;
        mediaType: MediaKind;
      }>(response);
      uploadedMediaUrlsRef.current.add(uploaded.url);
      setDraft((current) => ({
        ...current,
        media: current.media.map((item, mediaIndex) =>
          mediaIndex === index
            ? {
                ...item,
                url: uploaded.url,
                mediaType: uploaded.mediaType,
                alt: item.alt || file.name.replace(/\.[^.]+$/, ""),
              }
            : item,
        ),
      }));
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Le média n’a pas pu être téléversé.",
      );
    } finally {
      input.value = "";
      setUploadingMediaIndex(null);
    }
  }

  useEffect(() => {
    if (sessionAttempted.current) return;
    sessionAttempted.current = true;
    void (async () => {
      try {
        const token = await refreshSession();
        if (token) await loadDashboard();
      } catch {
        setDashboardError("La session admin n’a pas pu être vérifiée.");
      } finally {
        setSessionChecking(false);
      }
    })();
  }, [loadDashboard, refreshSession]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginPending(true);
    setDashboardError("");
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const session = await responseData<Session>(response);
      if (session.user.role !== "ADMIN") {
        await fetch("/api/v1/auth/logout", {
          method: "POST",
          credentials: "same-origin",
        });
        throw new Error("Ce compte n’a pas les droits administrateur.");
      }
      tokenRef.current = session.accessToken;
      setAccessToken(session.accessToken);
      setAdminName(session.user.name);
      setLoginPassword("");
      await loadDashboard();
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Connexion impossible.",
      );
    } finally {
      setLoginPending(false);
    }
  }

  async function logout() {
    try {
      await fetch("/api/v1/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      tokenRef.current = null;
      setAccessToken("");
      setAdminName("");
      setProducts([]);
      setOrders([]);
      setInquiries([]);
    }
  }

  function startNewProduct() {
    const pendingUploads = [...uploadedMediaUrlsRef.current];
    uploadedMediaUrlsRef.current.clear();
    if (pendingUploads.length > 0) {
      void deleteUnusedUploads(pendingUploads).then((failed) => {
        if (failed.length > 0) {
          setFormError("Certains fichiers non enregistrés n’ont pas pu être supprimés.");
        }
      });
    }
    originalMediaUrlsRef.current = [];
    setDraft(emptyDraft(categories[0]?.id ?? ""));
    setSlugEdited(false);
    setFormMessage("");
    setFormError("");
  }

  function editProduct(product: AdminProduct) {
    const pendingUploads = [...uploadedMediaUrlsRef.current];
    uploadedMediaUrlsRef.current.clear();
    if (pendingUploads.length > 0) {
      void deleteUnusedUploads(pendingUploads).then((failed) => {
        if (failed.length > 0) {
          setFormError("Certains fichiers non enregistrés n’ont pas pu être supprimés.");
        }
      });
    }
    originalMediaUrlsRef.current = product.images
      .map((item) => item.url)
      .filter((url) => url.startsWith("/uploads/"));
    const variant = product.variants[0];
    setDraft({
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      categoryId: product.category.id,
      price: String(product.basePrice),
      stockQuantity: String(variant?.stockQuantity ?? 0),
      expectedStockQuantity: String(variant?.stockQuantity ?? 0),
      weightGrams: product.weightGrams === null ? "" : String(product.weightGrams),
      sku: variant?.sku ?? "",
      status: product.status,
      media:
        product.images.length > 0
          ? product.images.map((item) => ({ ...item }))
          : [{ url: "", alt: "", mediaType: "IMAGE" }],
    });
    setSlugEdited(true);
    setFormMessage("");
    setFormError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormPending(true);
    setFormError("");
    setFormMessage("");
    const slug = draft.slug.trim() || slugify(draft.name);
    const sku = draft.sku.trim() || `LABOUTIK-${slug.toUpperCase().slice(0, 20)}`;
    const media = draft.media
      .filter((item) => item.url.trim())
      .map((item) => ({
        mediaType: item.mediaType,
        url: item.url.trim(),
        alt: item.alt.trim() || draft.name.trim(),
      }));

    try {
      if (media.length === 0) {
        throw new Error("Aucun média n’est prêt. Attendez la fin du téléversement ou ajoutez une URL directe. Formats acceptés : JPG, PNG, WebP, MP4 et WebM.");
      }
      const payload = {
        name: draft.name.trim(),
        slug,
        description: draft.description.trim(),
        categoryId: draft.categoryId,
        status: draft.status,
        basePrice: Number(draft.price),
        stockQuantity: Number(draft.stockQuantity),
        ...(draft.id && draft.expectedStockQuantity !== null
          ? { expectedStockQuantity: Number(draft.expectedStockQuantity) }
          : {}),
        weightGrams:
          draft.weightGrams.trim() === "" ? undefined : Number(draft.weightGrams),
        sku,
        media,
      };
      const response = await adminRequest(
        draft.id ? `/api/v1/admin/products/${draft.id}` : "/api/v1/admin/products",
        {
          method: draft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      await responseData<AdminProduct>(response);
      const selectedUrls = new Set(media.map((item) => item.url));
      const mediaToDelete = [
        ...originalMediaUrlsRef.current,
        ...uploadedMediaUrlsRef.current,
      ].filter((url) => !selectedUrls.has(url));
      const failedDeletes = await deleteUnusedUploads(mediaToDelete);
      originalMediaUrlsRef.current = media
        .map((item) => item.url)
        .filter((url) => url.startsWith("/uploads/"));
      uploadedMediaUrlsRef.current.clear();
      await loadDashboard();
      setDraft(emptyDraft(categories[0]?.id ?? ""));
      setSlugEdited(false);
      setFormMessage(
        failedDeletes.length > 0
          ? "Produit enregistré, mais certains anciens fichiers n’ont pas pu être supprimés."
          : "Produit enregistré.",
      );
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Le produit n’a pas pu être enregistré.",
      );
    } finally {
      setFormPending(false);
    }
  }

  async function archiveProduct(product: AdminProduct) {
    setDashboardError("");
    try {
      if (product.status === "ARCHIVED") {
        const response = await adminRequest(`/api/v1/admin/products/${product.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "ACTIVE" }),
        });
        await responseData<AdminProduct>(response);
      } else {
        if (
          !window.confirm(
            `Retirer « ${product.name} » de la boutique ? Son historique sera conservé.`,
          )
        ) {
          return;
        }
        await responseData<{ archived: boolean }>(
          await adminRequest(`/api/v1/admin/products/${product.id}`, {
            method: "DELETE",
          }),
        );
      }
      await loadDashboard();
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Le produit n’a pas pu être retiré.",
      );
    }
  }

  async function updateOrderStatus(order: AdminOrder) {
    const status = statusSelections[order.id];
    if (!status || status === order.status) return;
    if (
      status === "CANCELLED" &&
      !window.confirm("Annuler cette commande et remettre les articles en stock ?")
    ) {
      return;
    }
    setDashboardError("");
    try {
      const response = await adminRequest(
        `/api/v1/admin/orders/${order.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      await responseData<AdminOrder>(response);
      setStatusSelections((current) => ({ ...current, [order.id]: status }));
      await loadDashboard();
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Le statut n’a pas été modifié.",
      );
    }
  }

  async function updateInquiryStatus(
    inquiry: WholesaleInquiry,
    status: WholesaleInquiry["status"],
  ) {
    setDashboardError("");
    try {
      const response = await adminRequest(
        `/api/v1/admin/wholesale-inquiries/${inquiry.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      await responseData<WholesaleInquiry>(response);
      await loadDashboard();
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "La demande n’a pas été modifiée.",
      );
    }
  }

  if (sessionChecking) {
    return <main className="admin-login-screen"><p>Vérification de la session…</p></main>;
  }

  if (!accessToken) {
    return (
      <main className="admin-login-screen">
        <form className="admin-login-card" onSubmit={submitLogin}>
          <a className="admin-brand" href="/">LABOUTIK<span>.</span></a>
          <p className="admin-kicker">ESPACE SÉCURISÉ</p>
          <h1>Administration</h1>
          <p>Connectez-vous avec le compte administrateur de la boutique.</p>
          {dashboardError && <p className="admin-alert" role="alert">{dashboardError}</p>}
          <label htmlFor="admin-email">Adresse e-mail</label>
          <input
            id="admin-email"
            type="email"
            autoComplete="username"
            value={loginEmail}
            onChange={(event) => setLoginEmail(event.target.value)}
            required
          />
          <label htmlFor="admin-password">Mot de passe</label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            value={loginPassword}
            onChange={(event) => setLoginPassword(event.target.value)}
            required
          />
          <button className="admin-primary-button" type="submit" disabled={loginPending}>
            {loginPending ? "Connexion…" : "Se connecter"}
          </button>
          <a className="admin-back-link" href="/">Retour à la boutique</a>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="admin-brand" href="/">LABOUTIK<span>.</span><small>ADMIN</small></a>
        <div className="admin-account">
          <span>{adminName || "Administrateur"}</span>
          <button type="button" onClick={() => void logout()}>Déconnexion</button>
        </div>
      </header>

      <div className="admin-layout">
        <aside className="admin-sidebar">
          <p className="admin-kicker">GESTION DE LA BOUTIQUE</p>
          <button className={activeTab === "products" ? "active" : ""} onClick={() => setActiveTab("products")}>
            Produits <span>{products.length}</span>
          </button>
          <button className={activeTab === "orders" ? "active" : ""} onClick={() => setActiveTab("orders")}>
            Commandes <span>{orders.length}</span>
          </button>
          <button className={activeTab === "wholesale" ? "active" : ""} onClick={() => setActiveTab("wholesale")}>
            Demandes grossistes <span>{inquiries.length}</span>
          </button>
          <a href="/" className="admin-back-link">← Voir la boutique</a>
        </aside>

        <section className="admin-main">
          <div className="admin-page-heading">
            <div>
              <p className="admin-kicker">LABOUTIK · ADMINISTRATION</p>
              <h1>
                {activeTab === "products"
                  ? "Vos produits"
                  : activeTab === "orders"
                    ? "Commandes"
                    : "Demandes professionnelles"}
              </h1>
            </div>
            <button type="button" className="admin-secondary-button" onClick={() => void loadDashboard()}>
              Actualiser
            </button>
          </div>

          {dashboardError && <p className="admin-alert" role="alert">{dashboardError}</p>}
          {dashboardLoading && <p className="admin-loading" role="status">Mise à jour des données…</p>}

          {activeTab === "products" && (
            <div className="admin-products-layout">
              <form className="admin-panel admin-product-form" onSubmit={saveProduct}>
                <div className="admin-panel-heading">
                  <div>
                    <p className="admin-kicker">{draft.id ? "MODIFICATION" : "NOUVEAU PRODUIT"}</p>
                    <h2>{draft.id ? "Modifier le produit" : "Ajouter un produit"}</h2>
                  </div>
                  {draft.id && <button type="button" className="admin-text-button" onClick={startNewProduct}>Annuler</button>}
                </div>

                <label htmlFor="product-name">Nom du produit</label>
                <input
                  id="product-name"
                  value={draft.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setDraft((current) => ({
                      ...current,
                      name,
                      ...(!slugEdited ? { slug: slugify(name) } : {}),
                    }));
                  }}
                  maxLength={120}
                  required
                />

                <label htmlFor="product-slug">Adresse produit (slug)</label>
                <input
                  id="product-slug"
                  value={draft.slug}
                  onChange={(event) => {
                    setSlugEdited(true);
                    setDraft((current) => ({ ...current, slug: slugify(event.target.value) }));
                  }}
                  maxLength={140}
                  required
                />

                <div className="admin-form-grid">
                  <div>
                    <label htmlFor="product-category">Catégorie</label>
                    <select
                      id="product-category"
                      value={draft.categoryId}
                      onChange={(event) => setDraft((current) => ({ ...current, categoryId: event.target.value }))}
                      required
                    >
                      <option value="" disabled>Choisir une catégorie</option>
                      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="product-status">Publication</label>
                    <select
                      id="product-status"
                      value={draft.status}
                      onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as ProductDraft["status"] }))}
                    >
                      <option value="DRAFT">Brouillon</option>
                      <option value="ACTIVE">En ligne</option>
                      <option value="ARCHIVED">Archivé</option>
                    </select>
                  </div>
                </div>

                <label htmlFor="product-description">Description</label>
                <textarea
                  id="product-description"
                  value={draft.description}
                  onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
                  minLength={10}
                  maxLength={5000}
                  rows={4}
                  required
                />

                <div className="admin-form-grid admin-product-numbers">
                  <div>
                    <label htmlFor="product-price">Prix (FCFA)</label>
                    <input id="product-price" type="number" min="0" step="1" value={draft.price} onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))} required />
                  </div>
                  <div>
                    <label htmlFor="product-stock">{draft.id ? "Stock actuel" : "Quantité initiale"}</label>
                    <input id="product-stock" type="number" min="0" step="1" value={draft.stockQuantity} onChange={(event) => setDraft((current) => ({ ...current, stockQuantity: event.target.value }))} required />
                  </div>
                  <div>
                    <label htmlFor="product-weight">Poids (grammes)</label>
                    <input id="product-weight" type="number" min="0" step="1" placeholder="Facultatif" value={draft.weightGrams} onChange={(event) => setDraft((current) => ({ ...current, weightGrams: event.target.value }))} />
                  </div>
                  <div>
                    <label htmlFor="product-sku">Référence SKU</label>
                    <input id="product-sku" value={draft.sku} onChange={(event) => setDraft((current) => ({ ...current, sku: event.target.value }))} maxLength={100} placeholder="Générée depuis le nom" />
                  </div>
                </div>

                <div className="admin-media-heading">
                  <div>
                    <label>Médias du produit</label>
                    <p>Choisissez une photo depuis votre téléphone ou ajoutez une URL. Formats acceptés : JPG, PNG et WebP (15 Mo max), MP4 et WebM (100 Mo max).</p>
                  </div>
                  <button
                    type="button"
                    className="admin-text-button"
                    disabled={formPending || uploadingMediaIndex !== null}
                    onClick={() => setDraft((current) => ({
                      ...current,
                      media: [...current.media, { url: "", alt: "", mediaType: "IMAGE" }],
                    }))}
                  >
                    + Ajouter un média
                  </button>
                </div>
                <div className="admin-media-list">
                  {draft.media.map((media, index) => (
                    <div className="admin-media-row" key={index}>
                      <select
                        aria-label={`Type du média ${index + 1}`}
                        value={media.mediaType}
                        onChange={(event) => setDraft((current) => ({
                          ...current,
                          media: current.media.map((item, mediaIndex) =>
                            mediaIndex === index
                              ? { ...item, mediaType: event.target.value as MediaKind }
                              : item,
                          ),
                        }))}
                      >
                        <option value="IMAGE">Image</option>
                        <option value="VIDEO">Vidéo</option>
                      </select>
                      <input
                        aria-label={`URL du média ${index + 1}`}
                        type="url"
                        value={media.url}
                        onChange={(event) => setDraft((current) => ({
                          ...current,
                          media: current.media.map((item, mediaIndex) =>
                            mediaIndex === index ? { ...item, url: event.target.value } : item,
                          ),
                        }))}
                        placeholder="https://…"
                      />
                      <input
                        aria-label={`Texte alternatif du média ${index + 1}`}
                        value={media.alt}
                        onChange={(event) => setDraft((current) => ({
                          ...current,
                          media: current.media.map((item, mediaIndex) =>
                            mediaIndex === index ? { ...item, alt: event.target.value } : item,
                          ),
                        }))}
                        placeholder="Description (facultative)"
                        maxLength={300}
                      />
                      <div className="admin-media-upload-control">
                        <input
                          aria-label={`Téléverser un fichier pour le média ${index + 1}`}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                          disabled={formPending || uploadingMediaIndex !== null}
                          onChange={(event) => void uploadMedia(index, event)}
                        />
                        {uploadingMediaIndex === index && <span>Envoi…</span>}
                      </div>
                      <button
                        type="button"
                        className="admin-remove-media"
                        aria-label={`Retirer le média ${index + 1}`}
                        disabled={
                          draft.media.length === 1 ||
                          formPending ||
                          uploadingMediaIndex !== null
                        }
                        onClick={() => setDraft((current) => ({
                          ...current,
                          media: current.media.filter((_, mediaIndex) => mediaIndex !== index),
                        }))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {formError && <p className="admin-alert" role="alert">{formError}</p>}
                {formMessage && <p className="admin-success" role="status">{formMessage}</p>}
                <button className="admin-primary-button" type="submit" disabled={formPending || uploadingMediaIndex !== null}>
                  {formPending ? "Enregistrement…" : draft.id ? "Enregistrer les modifications" : "Créer le produit"}
                </button>
              </form>

              <div className="admin-product-list">
                {products.map((product) => {
                  const stock = product.variants[0]?.stockQuantity ?? 0;
                  return (
                    <article className="admin-product-card" key={product.id}>
                      <div className="admin-product-thumb">
                        {product.images[0]?.mediaType === "VIDEO" ? (
                          <video src={product.images[0].url} muted playsInline />
                        ) : product.images[0] ? (
                          <img src={product.images[0].url} alt={product.images[0].alt} />
                        ) : <span>Sans média</span>}
                      </div>
                      <div className="admin-product-card-content">
                        <div className="admin-product-card-title">
                          <div>
                            <span className={`admin-status admin-status-${product.status.toLowerCase()}`}>
                              {statusLabels[product.status]}
                            </span>
                            <h3>{product.name}</h3>
                          </div>
                          <strong>{formatPrice(product.basePrice)}</strong>
                        </div>
                        <p>{product.category.name} · {product.images.length} média{product.images.length === 1 ? "" : "s"} · {product.weightGrams === null ? "Poids non renseigné" : `${product.weightGrams} g`}</p>
                        <p className={stock > 0 ? "admin-stock" : "admin-stock admin-stock-empty"}>
                          {stock > 0 ? `${stock} unité${stock === 1 ? "" : "s"} en stock` : "Rupture de stock"}
                        </p>
                        <div className="admin-product-actions">
                          <button type="button" className="admin-secondary-button" onClick={() => editProduct(product)}>Modifier</button>
                          <button type="button" className="admin-text-button" onClick={() => void archiveProduct(product)}>
                            {product.status === "ARCHIVED" ? "Remettre en ligne" : "Retirer"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
                {!dashboardLoading && products.length === 0 && <p className="admin-empty">Aucun produit.</p>}
              </div>
            </div>
          )}

          {activeTab === "orders" && (
            <div className="admin-record-list">
              {orders.map((order) => {
                const options = orderTransitions[order.status] ?? [];
                const selectedStatus = statusSelections[order.id] ?? order.status;
                return (
                  <article className="admin-panel admin-record-card" key={order.id}>
                    <div className="admin-record-heading">
                      <div>
                        <span className={`admin-status admin-status-${order.status.toLowerCase()}`}>
                          {statusLabels[order.status] ?? order.status}
                        </span>
                        <h2>{order.orderNumber}</h2>
                        <p>{new Date(order.createdAt).toLocaleString("fr-FR")}</p>
                      </div>
                      <strong>{formatPrice(order.total)}</strong>
                    </div>
                    <p><strong>{order.customerName}</strong> · {order.customerPhone}</p>
                    <ul>{order.items.map((item, index) => <li key={`${order.id}-${index}`}>{item.productNameSnapshot} × {item.quantity}</li>)}</ul>
                    {options.length > 0 && (
                      <div className="admin-record-actions">
                        <select
                          aria-label={`Nouveau statut pour ${order.orderNumber}`}
                          value={selectedStatus}
                          onChange={(event) => setStatusSelections((current) => ({ ...current, [order.id]: event.target.value }))}
                        >
                          <option value={order.status}>{statusLabels[order.status] ?? order.status}</option>
                          {options.map((status) => <option key={status} value={status}>{statusLabels[status] ?? status}</option>)}
                        </select>
                        <button className="admin-secondary-button" type="button" disabled={selectedStatus === order.status} onClick={() => void updateOrderStatus(order)}>
                          Appliquer
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
              {!dashboardLoading && orders.length === 0 && <p className="admin-empty">Aucune commande pour le moment.</p>}
            </div>
          )}

          {activeTab === "wholesale" && (
            <div className="admin-record-list">
              {inquiries.map((inquiry) => (
                <article className="admin-panel admin-record-card" key={inquiry.id}>
                  <div className="admin-record-heading">
                    <div>
                      <span className={`admin-status admin-status-${inquiry.status.toLowerCase()}`}>
                        {statusLabels[inquiry.status]}
                      </span>
                      <h2>{inquiry.reference}</h2>
                    </div>
                    <time>{new Date(inquiry.createdAt).toLocaleDateString("fr-FR")}</time>
                  </div>
                  <p><strong>{inquiry.name}</strong>{inquiry.businessName ? ` · ${inquiry.businessName}` : ""}</p>
                  <p>{inquiry.requestDetails}</p>
                  {inquiry.status !== "CLOSED" && (
                    <div className="admin-record-actions">
                      <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={() => void updateInquiryStatus(inquiry, inquiry.status === "NEW" ? "CONTACTED" : "CLOSED")}
                      >
                        {inquiry.status === "NEW" ? "Marquer comme contactée" : "Clôturer la demande"}
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {!dashboardLoading && inquiries.length === 0 && <p className="admin-empty">Aucune demande grossiste.</p>}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
