import { parcelLabel } from "./cod-collections";
import { prisma } from "./prisma";
import { REPORT_START } from "./report-periods";
/** Monthly shipment rows are materialized for the ledger; date-range views use parcel dates. */
export async function expensesInRange(gte:Date,lte:Date, db: Pick<typeof prisma, "expense" | "shipmentLog"> = prisma) {
  const [manual,logs]=await Promise.all([
    db.expense.findMany({where:{date:{gte,lte},OR:[{sourceKey:null},{NOT:{sourceKey:{startsWith:"shipment-log:"}}}]},orderBy:{date:"desc"}}),
    db.shipmentLog.findMany({where:{deletedAt:null,date:{gte:new Date(Math.max(gte.getTime(),REPORT_START.getTime())),lte},shippingCost:{gt:0}},orderBy:{date:"desc"}}),
  ]);
  return [...manual,...logs.map(l=>({id:`parcel:${l.id}`,type:"office",category:"Shipments",amount:l.shippingCost,date:l.date,notes:`Parcel ${parcelLabel(l.number)} · ${l.courier}`,createdById:"",sourceKey:`shipment-log:${l.id}`}))];
}
