import mongoose, { Schema } from "mongoose";

interface IPendingRegistration extends mongoose.Document {
  email: string;
  name: string;
  phone: string;
  passwordHash: string;
  expiresAt: Date;
  sourceIdempotencyKey?: string;
}

const pendingRegistrationSchema = new Schema<IPendingRegistration>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // TTL index: auto-delete after 10 minutes
    },
    // AUTH-008 F2: links pending to the outbox job that created it so a worker
    // crash after pending creation can safely recover the SAME workflow without
    // taking over an unrelated/older pending registration.
    sourceIdempotencyKey: {
      type: String,
      required: false,
      trim: true,
    },
  },
  { timestamps: false },
);

export const PendingRegistration = mongoose.model<IPendingRegistration>(
  "PendingRegistration",
  pendingRegistrationSchema,
);
