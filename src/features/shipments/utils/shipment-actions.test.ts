import { describe, expect, it } from "vitest";
import { SHIPMENT_PERMISSIONS as P } from "../constants/shipment.constants";
import { shipmentActions } from "./shipment-actions";

const allowAll = () => true;
const allowOnly =
  (allowed: string[]) =>
  (permission: string): boolean =>
    allowed.includes(permission);

describe("shipmentActions", () => {
  it("offers direct dispatch for unassigned READY_TO_SHIP shipments when permitted", () => {
    expect(
      shipmentActions(
        {
          status: "READY_TO_SHIP",
          dispatchIntent: null,
          assignedTripId: null,
        },
        allowOnly([P.read, P.dispatch])
      )
    ).toEqual(["dispatch"]);
  });

  it("hides direct dispatch when the READY_TO_SHIP shipment is already assigned to a trip", () => {
    expect(
      shipmentActions(
        {
          status: "READY_TO_SHIP",
          dispatchIntent: null,
          assignedTripId: "2b919cf6-b3c6-45b6-a93d-753763ef5175",
        },
        allowAll
      )
    ).toEqual([]);
  });

  it("returns no actions while a dispatch intent is PENDING", () => {
    expect(
      shipmentActions(
        {
          status: "READY_TO_SHIP",
          dispatchIntent: {
            id: "11111111-1111-1111-1111-111111111111",
            status: "PENDING",
            orderVersion: 1,
            shipmentVersion: 2,
            actorId: "22222222-2222-2222-2222-222222222222",
            rejectionReason: null,
          },
          assignedTripId: null,
        },
        allowAll
      )
    ).toEqual([]);
  });

  it("keeps picking, packing, and delivery completion transitions working", () => {
    expect(
      shipmentActions(
        { status: "PENDING_PICK", dispatchIntent: null, assignedTripId: null },
        allowOnly([P.update])
      )
    ).toEqual(["start-picking"]);

    expect(
      shipmentActions(
        { status: "PICKING", dispatchIntent: null, assignedTripId: null },
        allowOnly([P.update])
      )
    ).toEqual(["mark-ready"]);

    expect(
      shipmentActions(
        { status: "DISPATCHED", dispatchIntent: null, assignedTripId: null },
        allowOnly([P.complete])
      )
    ).toEqual(["mark-delivered", "mark-failed"]);
  });
});
