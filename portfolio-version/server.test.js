import request from "supertest";
import { describe, it, expect, vi, beforeEach } from "vitest";

const { queryMock, mockUserRef } = vi.hoisted(() => {
  return {
    queryMock: vi.fn(),
    mockUserRef: { current: null },
  };
});

vi.mock("pg", () => {
  return {
    default: {
      Pool: vi.fn().mockImplementation(function () {
        return {
          query: queryMock,
        };
      }),
    },
  };
});

vi.mock("passport", () => {
  return {
    default: {
      initialize: () => (_req, _res, next) => next(),
      session: () => (req, _res, next) => {
        req.user = mockUserRef.current;
        next();
      },
      serializeUser: vi.fn(),
      deserializeUser: vi.fn(),
      use: vi.fn(),
      authenticate: () => (_req, _res, next) => next(),
    },
  };
});

vi.mock("passport-google-oauth20", () => {
  return {
    Strategy: vi.fn(function () {}),
  };
});

import { app } from "./server.js";

describe("server routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryMock.mockReset();
  });

  it("GET /up should return status up", async () => {
    const res = await request(app).get("/up");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "up" });
  });

  it("GET /login-failed should return 401", async () => {
    const res = await request(app).get("/login-failed");
    expect(res.status).toBe(401);
    expect(res.text).toBe("Google login failed.");
  });

  it("GET /api/me should return 401 if not logged in", async () => {
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ loggedIn: false });
  });

  it("GET /db-test should return 500 on db error", async () => {
    queryMock.mockRejectedValueOnce(new Error("DB failed"));

    const res = await request(app).get("/db-test");

    expect(res.status).toBe(500);
    expect(res.body.ok).toBe(false);
    expect(res.body.error).toBe("DB failed");
  });

  it("POST /api/friend-groups should return 401 if not logged in", async () => {
    const res = await request(app)
      .post("/api/friend-groups")
      .send({ name: "Roommates", emails: ["a@example.com"] });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Not logged in");
  });

  it("POST /api/friend-groups should return 400 if emails missing", async () => {
    mockUserRef.current = { email: "owner@example.com" };

    const res = await request(app)
      .post("/api/friend-groups")
      .send({ name: "Roommates", emails: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Please provide at least one email.");
  });

  it("POST /api/friend-groups should return 400 for invalid email", async () => {
    mockUserRef.current = { email: "owner@example.com" };

    const res = await request(app)
      .post("/api/friend-groups")
      .send({ name: "Roommates", emails: ["not-an-email"] });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain("Invalid email(s)");
  });

  it("POST /api/friend-groups should create group and members", async () => {
    mockUserRef.current = { email: "owner@example.com" };

    queryMock
      // ensureFriendGroupTables: create friend_groups
      .mockResolvedValueOnce({})
      // ensureFriendGroupTables: create friend_group_members
      .mockResolvedValueOnce({})
      // insert group
      .mockResolvedValueOnce({
        rows: [
          {
            id: 42,
            name: "Roommates",
            owner_email: "owner@example.com",
            created_at: "2026-03-29T00:00:00.000Z",
          },
        ],
      })
      // insert first member
      .mockResolvedValueOnce({})
      // insert second member
      .mockResolvedValueOnce({})
      // final select of members
      .mockResolvedValueOnce({
        rows: [
          { email: "a@example.com" },
          { email: "b@example.com" },
        ],
      });

    const res = await request(app)
      .post("/api/friend-groups")
      .send({
        name: "Roommates",
        emails: ["a@example.com", "b@example.com"],
      });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.group.id).toBe(42);
    expect(res.body.group.name).toBe("Roommates");
    expect(res.body.group.owner_email).toBe("owner@example.com");
    expect(res.body.group.emails).toEqual(["a@example.com", "b@example.com"]);
    expect(queryMock).toHaveBeenCalledTimes(6);
  });

  it("POST /api/friend-groups should deduplicate and normalize emails", async () => {
    mockUserRef.current = { email: "owner@example.com" };

    queryMock
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        rows: [
          {
            id: 7,
            name: "Study Group",
            owner_email: "owner@example.com",
            created_at: "2026-03-29T00:00:00.000Z",
          },
        ],
      })
      // only one member insert should happen after deduping
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        rows: [{ email: "friend@example.com" }],
      });

    const res = await request(app)
      .post("/api/friend-groups")
      .send({
        name: "Study Group",
        emails: [
          " Friend@Example.com ",
          "friend@example.com",
          "FRIEND@example.com",
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.group.emails).toEqual(["friend@example.com"]);
    expect(queryMock).toHaveBeenCalledTimes(5);
  });

  it("GET /api/friend-groups should return groups for current user", async () => {
    mockUserRef.current = { email: "owner@example.com" };

    queryMock
      // ensureFriendGroupTables: create friend_groups
      .mockResolvedValueOnce({})
      // ensureFriendGroupTables: create friend_group_members
      .mockResolvedValueOnce({})
      // select groups
      .mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            name: "Roommates",
            owner_email: "owner@example.com",
            created_at: "2026-03-29T00:00:00.000Z",
            emails: ["a@example.com", "b@example.com"],
          },
          {
            id: 2,
            name: "Project Team",
            owner_email: "owner@example.com",
            created_at: "2026-03-28T00:00:00.000Z",
            emails: ["c@example.com"],
          },
        ],
      });

    const res = await request(app).get("/api/friend-groups");

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.groups).toHaveLength(2);
    expect(res.body.groups[0].name).toBe("Roommates");
    expect(res.body.groups[1].emails).toEqual(["c@example.com"]);
    expect(queryMock).toHaveBeenCalledTimes(3);
  });

  it("GET /api/friend-groups should return 500 on db failure", async () => {
    mockUserRef.current = { email: "owner@example.com" };

    queryMock
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("select failed"));

    const res = await request(app).get("/api/friend-groups");

    expect(res.status).toBe(500);
    expect(res.body.error).toBe("select failed");
  });
});