import { initialState } from "./data.js";
import { AppError } from "./sie.js";
export class Store {
  constructor(db) {
    if (!db) throw new AppError("Database is not configured.", 503);
    this.db = db;
  }
  async state() {
    await this.db
      .prepare(
        "INSERT OR IGNORE INTO workspace_state (id,version,data) VALUES (1,0,?)",
      )
      .bind(JSON.stringify(initialState()))
      .run();
    const row = await this.db
      .prepare("SELECT version,data FROM workspace_state WHERE id=1")
      .first();
    const state = JSON.parse(row.data);
    // Enrich older saved workspaces with new matching metadata, preserving stock, prices and credit.
    const templates = initialState().catalogue;
    state.catalogue = state.catalogue.map((product) => {
      const template = templates.find((p) => p.sku === product.sku);
      return {
        ...template,
        ...product,
        identities: product.identities || template?.identities || [],
        packCount: product.packCount ?? template?.packCount,
      };
    });
    return { version: row.version, ...state };
  }
  async save(order) {
    if (order.parentId) {
      const parent = await this.get(order.parentId);
      if (
        ![
          "awaiting_approval",
          "needs_clarification",
          "held",
          "guard_blocked",
        ].includes(parent.status)
      )
        throw new AppError(
          "This draft was already finalized or revised. Refresh before continuing.",
          409,
        );
      const previousStatus = parent.status;
      parent.status = "superseded";
      parent.replacedBy = order.id;
      parent.updatedAt = order.updatedAt;
      const result = await this.db.batch([
        this.db
          .prepare(
            "UPDATE orders SET status=?,updated_at=?,data=? WHERE id=? AND status=?",
          )
          .bind(
            parent.status,
            parent.updatedAt,
            JSON.stringify(parent),
            parent.id,
            previousStatus,
          ),
        this.db
          .prepare(
            "INSERT INTO orders (id,created_at,updated_at,status,data) SELECT ?,?,?,?,? WHERE changes()=1",
          )
          .bind(
            order.id,
            order.createdAt,
            order.updatedAt,
            order.status,
            JSON.stringify(order),
          ),
        this.db
          .prepare(
            "INSERT INTO audit (order_id,at,action,detail) SELECT ?,?,?,? WHERE changes()=1",
          )
          .bind(
            parent.id,
            order.updatedAt,
            "order.superseded",
            JSON.stringify({ replacement: order.id }),
          ),
        this.db
          .prepare(
            "INSERT INTO audit (order_id,at,action,detail) SELECT ?,?,?,? WHERE changes()=1",
          )
          .bind(
            order.id,
            order.updatedAt,
            "order.analyzed",
            JSON.stringify({
              parentId: parent.id,
              status: order.status,
              trace: order.trace,
              rules: order.reasons,
            }),
          ),
      ]);
      if (result[0].meta.changes !== 1)
        throw new AppError(
          "The original draft changed during revision. Refresh and try again.",
          409,
        );
    } else
      await this.db.batch([
        this.db
          .prepare(
            "INSERT INTO orders (id,created_at,updated_at,status,data) VALUES (?,?,?,?,?)",
          )
          .bind(
            order.id,
            order.createdAt,
            order.updatedAt,
            order.status,
            JSON.stringify(order),
          ),
        this.event(order.id, "order.analyzed", {
          status: order.status,
          trace: order.trace,
          rules: order.reasons,
        }),
      ]);
    return order;
  }
  event(id, action, detail) {
    return this.db
      .prepare("INSERT INTO audit (order_id,at,action,detail) VALUES (?,?,?,?)")
      .bind(id, new Date().toISOString(), action, JSON.stringify(detail));
  }
  async get(id) {
    const r = await this.db
      .prepare("SELECT data FROM orders WHERE id=?")
      .bind(id)
      .first();
    if (!r) throw new AppError("Order not found.", 404);
    return JSON.parse(r.data);
  }
  async list() {
    const r = await this.db
      .prepare("SELECT data FROM orders ORDER BY created_at DESC LIMIT 100")
      .all();
    return r.results.map((x) => JSON.parse(x.data));
  }
  async audit(id) {
    const r = await this.db
      .prepare(
        "SELECT at,action,detail FROM audit WHERE order_id=? ORDER BY id",
      )
      .bind(id)
      .all();
    return r.results.map((x) => ({ ...x, detail: JSON.parse(x.detail) }));
  }
  async finalize(order, nextState, version) {
    // A version comparison and SQL changes() chain make inventory + credit + order + audit atomic.
    // A competing approval or a stale draft changes zero rows and cannot consume stock twice.
    const result = await this.db.batch([
      this.db
        .prepare(
          "UPDATE workspace_state SET data=?,version=version+1 WHERE id=1 AND version=? AND EXISTS (SELECT 1 FROM orders WHERE id=? AND status='awaiting_approval')",
        )
        .bind(JSON.stringify(nextState), version, order.id),
      this.db
        .prepare(
          "UPDATE orders SET status=?,updated_at=?,data=? WHERE id=? AND status='awaiting_approval' AND changes()=1",
        )
        .bind(order.status, order.updatedAt, JSON.stringify(order), order.id),
      this.db
        .prepare(
          "INSERT INTO audit (order_id,at,action,detail) SELECT ?,?,?,? WHERE changes()=1",
        )
        .bind(
          order.id,
          order.updatedAt,
          "order.approved",
          JSON.stringify({
            totalPaise: order.totalPaise,
            reference: order.transactionId,
            actor: "human approval",
            guard: order.messages.at(-1).guard,
          }),
        ),
    ]);
    if (result[0].meta.changes !== 1)
      throw new AppError(
        "Stock or credit changed while approving. Refresh and re-analyze this order.",
        409,
      );
    return order;
  }
  async reject(order) {
    order.status = "rejected";
    order.updatedAt = new Date().toISOString();
    const r = await this.db.batch([
      this.db
        .prepare(
          "UPDATE orders SET status=?,updated_at=?,data=? WHERE id=? AND status='awaiting_approval'",
        )
        .bind(order.status, order.updatedAt, JSON.stringify(order), order.id),
      this.db
        .prepare(
          "INSERT INTO audit (order_id,at,action,detail) SELECT ?,?,?,? WHERE changes()=1",
        )
        .bind(order.id, order.updatedAt, "order.rejected", '{"actor":"human"}'),
    ]);
    if (!r[0].meta.changes)
      throw new AppError("This order is no longer awaiting approval.", 409);
    return order;
  }
}
