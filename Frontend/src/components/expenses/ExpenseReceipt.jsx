"use client";
import Image from "next/image";
import { ImagePreview } from "@/components/common/image-preview";
import { uploadUrl, passthroughImageLoader } from "@/services/uploads.service";
export default function ExpenseReceipt({expense}) {
 if(!expense.receiptFileUrl) return <span className="text-muted-foreground">No receipt</span>;
 if(expense.receiptUpload?.deletedAt) return <span className="text-muted-foreground">Receipt file archived</span>;
 const src=uploadUrl(expense.receiptFileUrl), alt=expense.receiptUpload?.filename ?? "Expense receipt";
 if(!expense.receiptUpload?.contentType?.startsWith("image/")) return <a className="text-purple underline text-sm" href={src}>PDF receipt · Download</a>;
 return <ImagePreview images={[{src,alt,loader:passthroughImageLoader}]} className="size-14"><Image src={src} alt={alt} width={56} height={56} loader={passthroughImageLoader} className="size-14 object-cover rounded-sm" /></ImagePreview>;
}

