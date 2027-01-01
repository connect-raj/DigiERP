import prisma from '@/lib/prisma';
import { Role } from '@prisma/client';

export class UserRepository {
  private safeSelect = {
    id: true,
    username: true,
    role: true,
    status: true,
    createdAt: true,
    updatedAt: true,
  } as const;
  async findByUsername(username: string) {
    return prisma.user.findUnique({
      where: { username },
    });
  }

  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  async findAll() {
    return prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: this.safeSelect,
    });
  }

  async findSafeById(id: string) {
    return prisma.user.findUnique({ where: { id }, select: this.safeSelect });
  }

  async countActiveAdmins() {
    return prisma.user.count({ where: { role: 'admin', status: 'active' } });
  }

  async hasReferences(id: string) {
    const [payments, vendorPayments, stockTransactions] = await Promise.all([
      prisma.payment.count({ where: { recordedById: id } }),
      prisma.vendorPayment.count({ where: { recordedById: id } }),
      prisma.stockTransaction.count({ where: { performedById: id } }),
    ]);
    return payments > 0 || vendorPayments > 0 || stockTransactions > 0;
  }

  async create(data: { username: string; passwordHash: string; role: Role; status?: string }) {
    return prisma.user.create({ data, select: this.safeSelect });
  }

  async update(
    id: string,
    data: { username?: string; passwordHash?: string; role?: Role; status?: string }
  ) {
    return prisma.user.update({
      where: { id },
      data,
      select: this.safeSelect,
    });
  }

  async deleteUser(id: string) {
    return prisma.user.delete({
      where: { id },
    });
  }
}

export const userRepository = new UserRepository();
