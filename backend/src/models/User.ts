import mongoose, { Schema } from "mongoose";

export interface ICustomerAddress {
  _id: mongoose.Types.ObjectId;
  label: string;
  addressLine: string;
  city: string;
  pincode: string;
  isDefault: boolean;
}

export interface IUser extends mongoose.Document {
  name: string;
  email?: string;
  phone?: string;
  passwordHash?: string;
  googleId?: string;
  emailVerified: boolean;
  active: boolean;
  tokenVersion: number;
  addresses: ICustomerAddress[];
  createdAt: Date;
  updatedAt: Date;
}

const customerAddressSchema = new Schema<ICustomerAddress>(
  {
    label: { type: String, required: true, trim: true, maxlength: 30 },
    addressLine: { type: String, required: true, trim: true, minlength: 3, maxlength: 300 },
    city: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    pincode: { type: String, required: true, trim: true, match: /^\d{6}$/ },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    active: {
      type: Boolean,
      default: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
      select: false,
    },
    addresses: {
      type: [customerAddressSchema],
      default: [],
    },
  },
  { timestamps: true },
);

export const User = mongoose.model("User", userSchema);
